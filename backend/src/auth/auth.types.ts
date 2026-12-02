export interface AuthUser {
  id: bigint;
  sessionId: bigint;
  roles: string[];
  permissions: string[];
  isSuperAdmin: boolean;
}
export interface AccessPayload {
  sub: string; // user id
  sid: string; // auth_sessions.id
  typ: 'access';
}
