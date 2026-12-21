export interface MockRule {
  target: string;
  modifier: string;
  value: string;
  invert?: boolean;
  operator: string;
}

export interface MockResponse {
  uuid: string;
  body: string;
  latency: number;
  statusCode: number;
  label?: string;
  headers?: { key: string; value: string }[];
  filePath?: string;
  sendFileAsBody?: boolean;
  rules?: MockRule[];
  rulesOperator?: string;
  disableTemplating?: boolean;
  fallbackTo404?: boolean;
  default?: boolean;
  crudKey?: string;
  callbacks?: unknown[];
}

export interface MockRoute {
  uuid: string;
  type?: string;
  documentation?: string;
  method: string;
  endpoint: string;
  responses: MockResponse[];
  responseMode?: string | null;
  streamingMode?: string | null;
  streamingInterval?: number;
}

export interface TreeItem {
  type: 'folder' | 'route';
  uuid: string;
}

export interface MockFolder {
  uuid: string;
  name: string;
  children?: TreeItem[];
}

export interface MockConfig {
  uuid?: string;
  name?: string;
  routes: MockRoute[];
  folders?: MockFolder[];
  rootChildren?: TreeItem[];
  [key: string]: unknown;
}

export interface Session {
  authenticated: boolean;
  user: string | null;
  role: string | null;
  permissions: Record<string, boolean> | null;
}

export interface ActiveUser {
  username: string;
  role: string;
  lastSeen: string;
  current: boolean;
}
