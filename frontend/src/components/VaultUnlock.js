import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchWithAuth } from "../utils/fetchWithAuth";
import { API_BASE } from "../utils/api";
import { deriveKeyPBKDF2, decryptVault } from "../utils/crypto";

const VaultUnlock = ({ setVaultKeys }) => {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleUnlock = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetchWithAuth(`${API_BASE}/vault/retrieveBlob`, {
        method: "GET",
        credentials: "include",
      });
      
      const blob = await res.json(); // includes ciphertext, iv, salt, kdf, version
      const { ciphertext, iv, salt } = blob;

      const aesKey = await deriveKeyPBKDF2(password, salt);
      const decryptedJson = await decryptVault(ciphertext, iv, aesKey);
      const vault = JSON.parse(decryptedJson);

      // Import the ECDH and ECDSA keys
      // Note (25 Jun 25): To maximize security, ensure that extractable is set to FALSE. VaultSetup requires exportKey therefore true is required, but no longer necessary in importKey here.
      const importedECDH = await crypto.subtle.importKey(
        "pkcs8",
        new Uint8Array(vault.ecdh).buffer,
        { name: "ECDH", namedCurve: "P-256" },
        true,
        ["deriveKey", "deriveBits"]
      );

      const importedECDSA = await crypto.subtle.importKey(
        "pkcs8",
        new Uint8Array(vault.ecdsa).buffer,
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["sign"]
      );

      // Store the usable keys in parent/global state
      setVaultKeys({
        ecdhPrivateKey: importedECDH,
        ecdsaPrivateKey: importedECDSA,
      });
      
      // Set extractable to true first before using console.log to debug
      // console.log(importedECDH);
      // console.log(importedECDSA);

      navigate("/chat");

    } catch (err) {
      console.error("Vault unlock failed:", err);
      setError("Invalid password or corrupted vault.");

    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="vault-unlock-container">
      <form onSubmit={handleUnlock}>
        <h2>Unlock Your Vault</h2>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter vault password"
          required
        />
        <button type="submit" disabled={loading}>
          {loading ? "Decrypting..." : "Unlock"}
        </button>
        {error && <p className="error">{error}</p>}
      </form>
    </div>
  );
};

export default VaultUnlock;
