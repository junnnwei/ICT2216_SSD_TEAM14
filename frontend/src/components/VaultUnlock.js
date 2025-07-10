import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { fetchWithAuth } from "../utils/fetchWithAuth";
import { API_BASE } from "../utils/api";
import { deriveKeyPBKDF2, decryptVault, fromBase64 } from "../utils/crypto";
import PropTypes from "prop-types";

const VaultUnlock = ({ setVaultKeys }) => {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const handleUnlock = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetchWithAuth(`${API_BASE}/vault/retrieveBlob`, {
        method: "GET",
        credentials: "include",
      });

      if (!res.ok) {
        const { message } = await res.json();

        // If vault is locked
        if (res.status === 403 && message.includes("Vault access locked")) {
          alert(message);
          navigate("/login");
          return;
        }

        throw new Error(message || "Failed to retrieve vault blob");
      }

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

      const importedECDSAPriv = await crypto.subtle.importKey(
        "pkcs8",
        new Uint8Array(vault.ecdsa).buffer,
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["sign"]
      );

      // Next, also need to fetch ECDSA public key to store so that during presentation layer, it can verify own's message to display to sender
      const pubRes = await fetchWithAuth(`${API_BASE}/vault/self-public-key`, {
        method: "GET",
        credentials: "include",
      });

      if (!pubRes.ok) {
        const { error } = await pubRes.json(); // read backend error message
        throw new Error(`Public key fetch failed: ${error}`);
      }

      // Decode retrieved ECDSA self-public key
      const { ecdsaPublicKeyBase64 } = await pubRes.json();
      const rawPub = fromBase64(ecdsaPublicKeyBase64);

      const importedECDSAPub = await crypto.subtle.importKey(
        "spki",
        rawPub.buffer,
        { name: "ECDSA", namedCurve: "P-256" },
        true,
        ["verify"]
      );

      // Store the usable keys in parent/global state
      setVaultKeys({
        ecdhPrivateKey: importedECDH,
        ecdsaPrivateKey: importedECDSAPriv,
        ecdsaPublicKey: importedECDSAPub,
      });

      // clear failed attempts and lockout
      try {
        await fetchWithAuth(`${API_BASE}/vault/clear-failed`, {
          method: "POST",
          credentials: "include",
        });
      } catch (unlockErr) {
        console.warn("Vault unlocked but failed to clear lockout:", unlockErr);
      }

      const subscribed = searchParams.get("subscribed");
      if (subscribed === "1") {
        navigate("/chat?subscribed=1");
      } else {
        navigate("/chat");
      }
    } catch (err) {
      console.error("Vault unlock failed:", err);
      setError("Invalid password or corrupted vault.");

      // log vault failed attempts
      try {
        const logRes = await fetchWithAuth(`${API_BASE}/vault/log-failed`, {
          method: "POST",
          credentials: "include",
        });
        if (logRes.status === 403) {
          const { message } = await logRes.json();
          alert(message);
          navigate("/login");
          return;
        }
        if (!logRes.ok) {
          console.warn(
            "Failed to log vault unlock failed attempts:",
            await logRes.text()
          );
        }
      } catch (logErr) {
        console.warn(
          "Failed to log vault unlock failed attempts if any:",
          logErr
        );
      }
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

VaultUnlock.propTypes = {
  setVaultKeys: PropTypes.func.isRequired,
};

export default VaultUnlock;
