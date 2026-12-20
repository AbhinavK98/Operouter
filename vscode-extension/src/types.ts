export interface CatalogModel {
  id: string;
  sanitizedId: string;
  name: string;
  provider: string;
  description: string;
  created: number;
  contextLength: number;
  pricing: {
    promptPerMillion: number;
    completionPerMillion: number;
    isFree: boolean;
  };
  architecture: {
    inputModalities: string[];
    outputModalities: string[];
  };
  supportedParameters: string[];
}
