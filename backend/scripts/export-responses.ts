/**
 * What each API route returns, as the frontend receives it, written as plain TypeScript types to
 * frontend/src/lib/api-responses.gen.ts. Read from the controllers' real return types with the TypeScript compiler,
 * then turned into their JSON form: bigint → string (common/bigint.ts), Date → ISO string, functions dropped.
 *
 *   npm run api:responses -w backend            write the file
 *   npm run api:responses -w backend -- --check CI: fail if the file isn't what the code produces
 *
 * The OpenAPI document (export-openapi.ts) describes requests; this describes responses. Together they are the
 * contract the frontend's types are checked against (frontend/src/lib/api-contract.check.ts).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import * as ts from 'typescript';

const ROOT = join(__dirname, '..');
const OUT = join(ROOT, '..', 'frontend', 'src', 'lib', 'api-responses.gen.ts');
const PREFIX = '/api'; // app.setGlobalPrefix('api') in setup.ts
const VERBS: Record<string, string> = { Get: 'GET', Post: 'POST', Put: 'PUT', Patch: 'PATCH', Delete: 'DELETE' };

const config = ts.getParsedCommandLineOfConfigFile(join(ROOT, 'tsconfig.json'), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} })!;
const program = ts.createProgram(
  config.fileNames.filter((f) => f.includes('/src/')),
  config.options,
);
const checker = program.getTypeChecker();

function decoratorsOf(node: ts.Node) {
  return (ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : [])
    .map((d) => d.expression)
    .filter(ts.isCallExpression)
    .map((call) => ({ name: call.expression.getText(), args: call.arguments }));
}
const firstString = (args: ts.NodeArray<ts.Expression>) => {
  const a = args[0];
  return a && ts.isStringLiteralLike(a) ? a.text : '';
};
const joinPath = (...parts: string[]) =>
  (
    '/' +
    parts
      .map((p) => p.replace(/^\/|\/$/g, ''))
      .filter(Boolean)
      .join('/')
  ).replace(/:(\w+)/g, '{$1}');

// ── the type printer ─────────────────────────────────────────────────────────────────────────────────────────────
const MAX_DEPTH = 12;
function print(type: ts.Type, stack: number[] = []): string {
  const id = (type as { id?: number }).id ?? -1;
  if (stack.includes(id) || stack.length > MAX_DEPTH) return 'unknown';
  const next = [...stack, id];
  const f = type.flags;
  if (f & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) return 'unknown';
  if (f & ts.TypeFlags.Never) return 'never';
  if (f & (ts.TypeFlags.Void | ts.TypeFlags.Undefined)) return 'undefined';
  if (f & ts.TypeFlags.Null) return 'null';
  if (f & (ts.TypeFlags.BigInt | ts.TypeFlags.BigIntLiteral)) return 'string';
  if (f & ts.TypeFlags.StringLiteral) return JSON.stringify((type as ts.StringLiteralType).value);
  if (f & ts.TypeFlags.NumberLiteral) return String((type as ts.NumberLiteralType).value);
  if (f & ts.TypeFlags.BooleanLiteral) return checker.typeToString(type);
  if (f & ts.TypeFlags.String || f & ts.TypeFlags.TemplateLiteral) return 'string';
  if (f & ts.TypeFlags.Number) return 'number';
  if (f & ts.TypeFlags.Boolean) return 'boolean';
  if (type.isUnion()) {
    const parts = [...new Set(type.types.map((t) => print(t, next)))];
    if (parts.includes('unknown')) return 'unknown';
    const bool = parts.includes('true') && parts.includes('false'); // TypeScript keeps `boolean` as true | false
    const named = bool ? ['boolean', ...parts.filter((p) => p !== 'true' && p !== 'false')] : parts;
    return named.sort((a, b) => Number(a === 'null' || a === 'undefined') - Number(b === 'null' || b === 'undefined')).join(' | ');
  }
  if (type.isIntersection()) return type.types.map((t) => wrap(print(t, next))).join(' & ');
  if (f & ts.TypeFlags.Object) {
    const name = type.getSymbol()?.getName();
    if (name === 'Date') return 'string';
    if (name === 'Promise') return print(checker.getTypeArguments(type as ts.TypeReference)[0], next);
    if (checker.isArrayType(type)) return `Array<${print(checker.getTypeArguments(type as ts.TypeReference)[0], next)}>`;
    if (checker.isTupleType(type))
      return `[${checker
        .getTypeArguments(type as ts.TypeReference)
        .map((t) => print(t, next))
        .join(', ')}]`;
    if (type.getCallSignatures().length && !type.getProperties().length) return 'never';
    const props = checker
      .getPropertiesOfType(type)
      .filter((p) => !p.getName().startsWith('__@')) // symbol keys (Symbol.toStringTag, …) aren't in JSON
      .map((p) => {
        const pt = checker.getTypeOfSymbol(p);
        if (pt.getCallSignatures().length && !(pt.flags & ts.TypeFlags.Union)) return null; // methods don't reach JSON
        const optional = !!(p.flags & ts.SymbolFlags.Optional);
        const text = print(pt, next);
        if (text === 'undefined') return null; // left out of the JSON
        // `x: T | undefined` is left out of the JSON when undefined, like an optional property
        const maybe = optional || text.endsWith(' | undefined');
        return `${key(p.getName())}${maybe ? '?' : ''}: ${text.replace(/ \| undefined$/, '')}`;
      })
      .filter(Boolean);
    const index = checker.getIndexInfosOfType(type).map((i) => `[k: ${print(i.keyType, next)}]: ${print(i.type, next)}`);
    return `{ ${[...props, ...index].join('; ')} }`;
  }
  return 'unknown';
}
const wrap = (s: string) => (s.includes(' | ') ? `(${s})` : s);
const key = (k: string) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k));

// ── routes ──────────────────────────────────────────────────────────────────────────────────────────────────────
const routes = new Map<string, string>();
for (const sf of program.getSourceFiles()) {
  if (!sf.fileName.endsWith('.controller.ts') || sf.fileName.includes('node_modules')) continue;
  for (const cls of sf.statements.filter(ts.isClassDeclaration)) {
    const ctl = decoratorsOf(cls).find((d) => d.name === 'Controller');
    if (!ctl) continue;
    const base = firstString(ctl.args);
    for (const m of cls.members.filter(ts.isMethodDeclaration)) {
      const decs = decoratorsOf(m);
      const route = decs.find((d) => VERBS[d.name]);
      if (!route) continue;
      // @Res() hands the response to the method (a file, a redirect); @Res({ passthrough: true }) still returns the body
      const usesRes = m.parameters.some((p) => decoratorsOf(p).some((d) => d.name === 'Res' && !/passthrough:\s*true/.test(d.args.map((a) => a.getText()).join())));
      const sig = checker.getSignatureFromDeclaration(m)!;
      const returned = checker.getReturnTypeOfSignature(sig);
      const body = usesRes ? 'unknown' : print(checker.getAwaitedType(returned) ?? returned); // Promise, PrismaPromise, …
      const k = `${VERBS[route.name]} ${joinPath(PREFIX, base, firstString(route.args))}`;
      if (routes.has(k)) throw new Error(`${k} is declared twice (${relative(ROOT, sf.fileName)})`);
      routes.set(k, body);
    }
  }
}

const lines = [...routes.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `  ${JSON.stringify(k)}: ${v};`);
const text = `/**
 * What each API route returns, in its JSON form (bigint and Date as strings). Generated from the controllers by
 * backend/scripts/export-responses.ts (npm run api:contract); do not edit. "unknown" = a file or a redirect.
 */
export interface ApiResponses {
${lines.join('\n')}
}
`;

if (process.argv.includes('--check')) {
  let old = '';
  try {
    old = readFileSync(OUT, 'utf8');
  } catch {
    /* missing */
  }
  if (old !== text) {
    console.error('frontend/src/lib/api-responses.gen.ts is out of date with the API. Run `npm run api:contract` and commit.');
    process.exit(2);
  }
  console.log(`api-responses.gen.ts matches the API (${routes.size} routes).`);
} else {
  writeFileSync(OUT, text);
  console.log(`wrote frontend/src/lib/api-responses.gen.ts (${routes.size} routes)`);
}
