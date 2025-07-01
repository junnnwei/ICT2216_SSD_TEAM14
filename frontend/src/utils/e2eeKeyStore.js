/* This serves as an in-memory key store to store AES keys & ECDSA public keys to avoid fetching/deriving on every message*/

// AES Key -> Obtained after ECDH Key Exchange
// ECDSA Public Key -> Obtained from DB
const e2eeKeyStore = {
  aesKeys: {},      // chat_id => CryptoKey
  pubECDSAKeys: {}, // user_id => CryptoKey
};

export function setAESKey(chatId, key) {
  e2eeKeyStore.aesKeys[chatId] = key;
}
export function getAESKey(chatId) {
  return e2eeKeyStore.aesKeys[chatId] || null;
}

export function setPeerECDSAPub(userId, key) {
  e2eeKeyStore.pubECDSAKeys[userId] = key;
}
export function getPeerECDSAPub(userId) {
  return e2eeKeyStore.pubECDSAKeys[userId] || null;
}

export function clearE2EEKeystore() {
  e2eeKeyStore.aesKeys = {};
  e2eeKeyStore.pubECDSAKeys = {};
}
