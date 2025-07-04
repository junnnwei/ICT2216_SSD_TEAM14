export function base64ToArrayBuffer(base64) {
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  } catch (e) {
    console.error("Invalid Base64 string:", base64);
    throw e;
  }
}

export function fromBase64(base64String) {
  return Uint8Array.from(atob(base64String), c => c.charCodeAt(0));
}

// General function
export function toBase64(uint8Array) {
  return Promise.resolve(
    btoa(String.fromCharCode(...uint8Array))
  );
}

// Chat Support
  /* 
  Important:

   MAX_RECOMMENDED_CONTENT_LENGTH here is set to determine whether it should just do a btoa(String.fromCharCode(...uint8Array)) or to use the other return statement
   This is important since conversion is done on the client's browser, and the thing bottlenecking is the client's browser which may cause it to be unresponsive, 
   while the server is capable enough to support sufficient large byte size 
   */

// Recommended size: 45000 to 65000 bytes, 65000 bytes is set to our baseline maximum for text.
export function toBase64Chat(uint8Array, content_type_id) {
  const MAX_RECOMMENDED_CONTENT_LENGTH = 65000;
  console.log(uint8Array.length);

  // Check if text, this is to be treated with one method only as compared to image files
  const isText = content_type_id === 1;

  if (isText && uint8Array.length > MAX_RECOMMENDED_CONTENT_LENGTH)  {
    return Promise.reject(new Error("Text message too long. Please shorten your message."));
  }

  // Safe to use direct encoding
  if (uint8Array.length < MAX_RECOMMENDED_CONTENT_LENGTH) {
    return Promise.resolve(
      btoa(String.fromCharCode(...uint8Array))
    );
  }

  // If not text, check whether its within recommended content length & determine best safe method to use
  if (uint8Array.length < MAX_RECOMMENDED_CONTENT_LENGTH) {
    return Promise.resolve(
      btoa(String.fromCharCode(...uint8Array))
    );
  }

  return new Promise((resolve, reject) => {
    const blob = new Blob([uint8Array]);
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = reader.result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}


export async function deriveKeyPBKDF2(password, saltBase64) {
  const salt = base64ToArrayBuffer(saltBase64);
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: 200000,
      hash: "SHA-256"
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );
}

export async function decryptVault(ciphertextBase64, ivBase64, key) {
  const iv = base64ToArrayBuffer(ivBase64);
  const ciphertext = base64ToArrayBuffer(ciphertextBase64);
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ciphertext
  );
  return new TextDecoder().decode(decrypted);
}

// Function: Key Derivation using HKDF
export async function deriveAESKeyFromECDH(myECDHPrivKey, peerECDHPubKey) {
  const sharedBits = await crypto.subtle.deriveBits(
    {
      name: "ECDH",
      public: peerECDHPubKey,
    },
    myECDHPrivKey,
    256
  );

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    sharedBits,
    "HKDF",
    false,
    ["deriveKey"]
  );

  // HKDF requires sharedSecret, salt & info to derive an output key

  // Salt is zero-ed here to obtain deterministic key to ensure that each chat ID holds a single symmetric key (only derivable with ECDH key exchange)

  // This implementation is fine as the shared secret (keyMaterial) from the ECDH key exchange is of high-entropy with 256-bit random scalar multiplication
  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new Uint8Array(0),
      info: new TextEncoder().encode("aes-gcm"),
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
}

// Encryption Logic
export async function encryptMessage(aesKey, plaintext, content_type_id) {
  const encoder = new TextEncoder();
  const iv = crypto.getRandomValues(new Uint8Array(12));

  try {
    const ciphertextBuffer = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      aesKey,
      encoder.encode(plaintext)
    );

    return {
      iv: await toBase64(iv),
      ciphertext: await toBase64Chat(new Uint8Array(ciphertextBuffer), content_type_id)
    };
  } catch (err) {
    console.error("Encryption failed:", err.message);
    throw err;
  }
}

export async function decryptMessage(aesKey, ciphertextArray, ivArray) {
  try {
    const iv = new Uint8Array(ivArray);
    const ciphertext = new Uint8Array(ciphertextArray);

    const decryptedBuffer = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      aesKey,
      ciphertext
    );

    return new TextDecoder().decode(decryptedBuffer);
  } catch (err) {
    return "[Decryption failed]";
  }
}


// Digital Signature Logic
export async function signMessage(privateKey, dataString) {
  const encoder = new TextEncoder();
  const signatureBuffer = await crypto.subtle.sign(
    { name: "ECDSA", hash: { name: "SHA-256" } },
    privateKey,
    encoder.encode(dataString)
  );

  return Array.from(new Uint8Array(signatureBuffer));
}

export async function verifyMessage(publicKey, dataString, signatureArray) {
  const encoder = new TextEncoder();
  const signature = new Uint8Array(signatureArray);

  return await crypto.subtle.verify(
    {
      name: "ECDSA",
      hash: { name: "SHA-256" },
    },
    publicKey,
    signature,
    encoder.encode(dataString)
  );
}

