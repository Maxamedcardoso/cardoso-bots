export type BotCategory =
  | 'ai-voice'
  | 'moderation-safety'
  | 'community-support'
  | 'engagement'
  | 'utility-analytics';

export type BotIconName =
  | 'Sparkles'
  | 'Mic'
  | 'ShieldAlert'
  | 'Ticket'
  | 'UserCheck'
  | 'Languages'
  | 'Trophy'
  | 'Music'
  | 'Workflow'
  | 'BarChart3';

export type ResourceProfile = 'light' | 'medium' | 'heavy-optional';

export interface BotCommandSpec {
  name: string;
  usage: string;
  description: string;
  accessLevel: 'Everyone' | 'Moderator' | 'Administrator';
}

export interface BotConfigOption {
  key: string;
  label: string;
  type: 'boolean' | 'select' | 'string' | 'number';
  defaultValue: string;
  description: string;
}

export interface BotDefinition {
  id: string;
  slug: string;
  name: string;
  shortTagline: string;
  category: BotCategory;
  categoryLabel: string;
  icon: BotIconName;
  accentFrom: string;
  accentTo: string;
  releasePhase: number;
  status: 'catalog-documented' | 'active';
  summary: string;
  longDescription: string;
  languages: string[];
  capabilities: string[];
  commands: BotCommandSpec[];
  requiredPermissions: string[];
  configOptions: BotConfigOption[];
  privacyGuarantees: string[];
  freeFirstNotes: string;
  resourceProfile: ResourceProfile;
  ramRecommendation: string;
}

export interface DevelopmentPhase {
  phase: number;
  title: string;
  somaliTitle: string;
  status: 'completed' | 'next' | 'planned';
  summary: string;
  deliverables: string[];
}

export interface FreeFirstTierItem {
  layer: string;
  freeOption: string;
  limitsAndNotes: string;
  optionalPaidPath: string;
}

export interface PlatformStatusResponse {
  brand: string;
  tagline: string;
  version: string;
  currentPhase: number;
  environment: string;
  apiStatus: 'online';
  totalBotsCataloged: number;
  phases: DevelopmentPhase[];
  freeFirstMatrix: FreeFirstTierItem[];
  timestamp: string;
}

export interface SupportInquiryInput {
  name: string;
  email: string;
  topic: 'general' | 'bot-setup' | 'self-hosting' | 'security' | 'partnership';
  serverSize: 'under-100' | '100-1000' | '1000-10000' | '10000-plus' | 'not-applicable';
  message: string;
}

export interface SupportInquiryReceipt {
  referenceId: string;
  receivedAt: string;
  topic: SupportInquiryInput['topic'];
  storageMode: string;
  message: string;
}
