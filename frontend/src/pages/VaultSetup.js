import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/VaultSetup.css";
import { API_BASE } from "../utils/api";
import { fetchWithAuth } from "../utils/fetchWithAuth";

// Helper: Base64 Conversion
function toBase64(uint8Array) {
  return btoa(String.fromCharCode(...uint8Array));
}

// Function: Check if vault password strong enough
const isStrongPassword = (pwd) => {
  const minLength = 12;
  const upper = /[A-Z]/.test(pwd);
  const lower = /[a-z]/.test(pwd);
  const digit = /\d/.test(pwd);
  const special = /[!@#$%^&*(),.?":{}|<>]/.test(pwd);
  const noSpaces = !/\s/.test(pwd);
  const strengthCount = [upper, lower, digit, special].filter(Boolean).length;

  return pwd.length >= minLength && strengthCount >= 3 && noSpaces;
};

const VaultSetup = () => {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

  useEffect(() => {
    const checkAuth = async () => {
      const res = await fetchWithAuth(`${API_BASE}/me`, {
        method: "GET",
        credentials: "include",
      });

      if (!res.ok) {
        navigate("/login");
      }
    };

    checkAuth();
  }, [navigate]);

  const generateKeysAndEncrypt = async (userId) => {
    const enc = new TextEncoder();

    // Generate ECDH Key Pair
    const ecdhKeyPair = await crypto.subtle.generateKey(
      { name: "ECDH", namedCurve: "P-256" },
      true,
      ["deriveKey", "deriveBits"]
    );

    // Generate ECDSA Key Pair
    const ecdsaKeyPair = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"]
    );

    // Export Private Keys
    const ecdhPriv = await crypto.subtle.exportKey(
      "pkcs8",
      ecdhKeyPair.privateKey
    );
    const ecdsaPriv = await crypto.subtle.exportKey(
      "pkcs8",
      ecdsaKeyPair.privateKey
    );

    // Prepare JSON object to contain both private keys
    const privateBlob = {
      ecdh: Array.from(new Uint8Array(ecdhPriv)),
      ecdsa: Array.from(new Uint8Array(ecdsaPriv)),
    };

    // Generate salt and IV to derive AES-GCM key using PBKDF2
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));

    // Requirement: Wrapper to obtain CryptoKey object to be used to generate AES Key
    const passwordKey = await crypto.subtle.importKey(
      "raw",
      enc.encode(password),
      "PBKDF2",
      false,
      ["deriveKey"]
    );

    // AES Key Generation
    const aesKey = await crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt,
        iterations: 200000,
        hash: "SHA-256",
      },
      passwordKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt"]
    );

    // Encrypt the private keys to support E2EE
    const plaintext = enc.encode(JSON.stringify(privateBlob));
    const ciphertext = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      aesKey,
      plaintext
    );

    // Construct and upload blob
    const blob = {
      ciphertext: toBase64(new Uint8Array(ciphertext)),
      salt: toBase64(salt),
      iv: toBase64(iv),
      kdf: { algo: "PBKDF2", iterations: 200000 },
      version: 1,
    };

    // Export Public Key
    const ecdhPub = await crypto.subtle.exportKey(
      "spki",
      ecdhKeyPair.publicKey
    );
    const ecdsaPub = await crypto.subtle.exportKey(
      "spki",
      ecdsaKeyPair.publicKey
    );

    const publicKeys = {
      ecdh_public: toBase64(new Uint8Array(ecdhPub)),
      ecdsa_public: toBase64(new Uint8Array(ecdsaPub)),
    };

    const upload = await fetchWithAuth(`${API_BASE}/vault/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        ...blob,
        ...publicKeys,
      }),
    });

    if (!upload.ok) throw new Error("Failed to upload vault.");

    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      setLoading(false);
      return;
    }

    if (!isStrongPassword(password)) {
      setError(
        "Password must be at least 12 characters and include 3 of the 4 types: uppercase, lowercase, number, special character. No spaces allowed."
      );
      setLoading(false);
      return;
    }

    try {
      // Get user ID
      const res = await fetchWithAuth(`${API_BASE}/me`, {
        method: "GET",
        credentials: "include",
      });
      const data = await res.json();

      if (!data?.id) throw new Error("Could not retrieve user ID.");

      await generateKeysAndEncrypt(data.id);
      setSuccess("Vault successfully created. Redirecting...");
      setTimeout(() => navigate("/chat"), 2000);
    } catch (err) {
      console.error("Vault setup error:", err);
      setError("Vault setup failed. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="vault-setup-container">
      <h2>Secure Your Vault</h2>
      <form onSubmit={handleSubmit}>
        <div className="form-warning">
          Password must be at least 12 characters long and include at least 3
          of: uppercase, lowercase, number, and special character. No spaces
          allowed.
        </div>
        <div className="vault-form-group">
          <label htmlFor="password">Vault Password:</label>
          <input
            type="password"
            id="password"
            value={password}
            onChange={(e) => setPassword(e.target.value.replace(/\s/g, ""))}
            placeholder="Create a strong password"
            required
          />
        </div>
        <div className="vault-form-group">
          <label htmlFor="confirmPassword">Confirm Password:</label>
          <input
            type="password"
            id="confirmPassword"
            value={confirmPassword}
            onChange={(e) =>
              setConfirmPassword(e.target.value.replace(/\s/g, ""))
            }
            placeholder="Repeat password"
            required
          />
        </div>
        <div className="form-warning">
          <p>
            <strong>Important:</strong> This vault password encrypts your
            private keys. If you forget it, your encrypted conversations will be{" "}
            <strong>permanently inaccessible</strong>. We cannot recover this
            password for you. Your subsequent logins will require this vault
            password.
          </p>
        </div>
        {error && <div className="vault-error">{error}</div>}
        {success && <div className="vault-success">{success}</div>}
        <button type="submit" disabled={loading}>
          {loading ? "Encrypting..." : "Create Vault"}
        </button>
      </form>
    </div>
  );
};

export default VaultSetup;
