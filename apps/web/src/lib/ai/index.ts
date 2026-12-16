export { completeChat, testConnection, type CompleteChatOptions, type CompleteChatResult } from './client'
export { AiError, isAiError, type AiErrorCode } from './errors'
export {
  aiSecretsReady,
  aiSecretsHint,
  encryptSecret,
  decryptSecret,
  maskSecret,
  secretHint,
} from './encrypt'
export {
  loadAiSettings,
  saveAiProvider,
  updateAiProvider,
  deleteAiProvider,
  setAiSource,
  decryptProviderKey,
} from './settings'
export { aiUsageSnapshot, reserveAiRequest, commitAiTokens, releaseAiRequest } from './usage'
