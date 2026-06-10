export interface Skill {
  id: string;
  name: string;
  description: string;
  code: string;
  isDefault: boolean;
}

export interface LogLine {
  timestamp: string;
  type: "info" | "success" | "warning" | "error" | "code" | "system";
  message: string;
}

export interface DbConfig {
  name: string;
  user: string;
  pass: string;
  port: number;
}

export interface RepoConfig {
  url: string;
  branch: string;
  sshKeyStatus: string;
}

export interface GenerateResult {
  dockerfile: string;
  dockerCompose: string;
  coolifyNote: string;
}
