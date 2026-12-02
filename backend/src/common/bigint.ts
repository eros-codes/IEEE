/**
 * All ids are BIGINT, which Prisma returns as `bigint`. JSON.stringify can't handle bigint,
 * so ids go out as strings ("42"). The frontend treats ids as strings everywhere.
 */
declare global {
  interface BigInt {
    toJSON(): string;
  }
}
BigInt.prototype.toJSON = function () {
  return this.toString();
};
export {};
