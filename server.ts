import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
// Load environment variables for local development
dotenv.config();

import { doc, getDoc } from "firebase/firestore";
import { db } from "./src/lib/firebase";
import firebaseConfigJson from "./firebase-applet-config.json";
import { adminConfigured, getAdminAuth, getAdminDb } from "./server/admin-sdk";
import { isMainAdminIdentity } from "./src/lib/admin-config";



const getDirname = () => {
  if (typeof __dirname !== "undefined") {
    return __dirname;
  }
  try {
    if (typeof import.meta !== "undefined" && import.meta.url) {
      return path.dirname(fileURLToPath(import.meta.url));
    }
  } catch {
    // fallback to process.cwd()
  }
  return process.cwd();
};
const __appDirname = getDirname();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Enforce maximum request payload size
  app.use(express.json({ limit: "2mb" }));

  // API health check
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  // Reusable token verification helper
  async function verifyFirebaseIdToken(idToken: string): Promise<{ uid: string; email: string; isGlobalAdmin: boolean } | null> {
    const apiKey = process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || firebaseConfigJson.apiKey;
    if (!apiKey || !idToken) return null;

    try {
      const verifyRes = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken })
      });

      if (!verifyRes.ok) return null;
      const verifyData = await verifyRes.json();
      const verifiedUser = verifyData.users?.[0];
      if (!verifiedUser || !verifiedUser.localId) return null;

      let isGlobalAdmin = false;
      if (verifiedUser.customAttributes) {
        try {
          const claims = typeof verifiedUser.customAttributes === 'string' 
            ? JSON.parse(verifiedUser.customAttributes) 
            : verifiedUser.customAttributes;
          if (claims.isGlobalAdmin === true || claims.superadmin === true || (claims.admin === true && claims.role === 'superadmin')) {
            isGlobalAdmin = true;
          }
        } catch {
          // ignore parse error
        }
      }

      // The designated main-admin account (email must be verified by Firebase)
      if (isMainAdminIdentity(verifiedUser.email, verifiedUser.emailVerified)) {
        isGlobalAdmin = true;
      }

      // Check environment-configured admin UID if provided
      if (process.env.GLOBAL_ADMIN_UID && verifiedUser.localId === process.env.GLOBAL_ADMIN_UID) {
        isGlobalAdmin = true;
      }

      return {
        uid: verifiedUser.localId,
        email: verifiedUser.email || "",
        isGlobalAdmin
      };
    } catch (e) {
      console.error("[Auth] verifyFirebaseIdToken error:", e);
      return null;
    }
  }

  // Server-side verification for Global Admin authorization (No hardcoded emails, strict token validation)
  app.post("/api/admin/verify-status", async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Unauthorized", isGlobalAdmin: false });
    }

    const idToken = authHeader.split("Bearer ")[1]?.trim();
    if (!idToken) {
      return res.status(401).json({ error: "Unauthorized", isGlobalAdmin: false });
    }

    const verified = await verifyFirebaseIdToken(idToken);
    if (!verified) {
      return res.status(401).json({ error: "Invalid token", isGlobalAdmin: false });
    }

    return res.json({
      uid: verified.uid,
      isGlobalAdmin: verified.isGlobalAdmin
    });
  });

  // AI Financial Assistant Endpoint (AccuInsights Deterministic Intelligence & Backend Tool Calling)
  // ---------------------------------------------------------------------
  // MAIN APP ADMIN API - only callable by verified global admins (custom claim)
  // ---------------------------------------------------------------------
  const UID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

  async function requireMainAdmin(req: express.Request, res: express.Response) {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      res.status(401).json({ error: "Unauthorized" });
      return null;
    }
    if (!verified.isGlobalAdmin) {
      res.status(403).json({ error: "Only the main app admin can do this." });
      return null;
    }
    if (!adminConfigured()) {
      res.status(501).json({ error: "Server is missing Firebase Admin credentials (set FIREBASE_SERVICE_ACCOUNT)." });
      return null;
    }
    return verified;
  }

  // Suspend (disable sign-in) or restore a user account
  app.post("/api/admin/users/disable", async (req, res) => {
    const admin = await requireMainAdmin(req, res);
    if (!admin) return;
    const { uid, disabled } = req.body || {};
    if (typeof uid !== "string" || !UID_PATTERN.test(uid) || typeof disabled !== "boolean") {
      return res.status(400).json({ error: "uid and disabled(boolean) are required" });
    }
    if (uid === admin.uid) return res.status(400).json({ error: "You cannot suspend your own account." });
    try {
      const auth = getAdminAuth();
      const target = await auth.getUser(uid);
      if (target.customClaims?.superadmin === true) {
        return res.status(400).json({ error: "Remove main-admin rights first before suspending this account." });
      }
      await auth.updateUser(uid, { disabled });
      if (disabled) await auth.revokeRefreshTokens(uid);
      await getAdminDb().collection("users").doc(uid).set(
        disabled
          ? { approved: false, status: "suspended", updatedAt: new Date() }
          : { approved: true, status: "approved", updatedAt: new Date() },
        { merge: true }
      );
      res.json({ success: true, uid, disabled });
    } catch (e: any) {
      console.error("[admin] disable failed:", e);
      res.status(500).json({ error: e?.message || "Failed to update account" });
    }
  });

  // Permanently delete a user: sign-in account AND profile
  app.post("/api/admin/users/delete", async (req, res) => {
    const admin = await requireMainAdmin(req, res);
    if (!admin) return;
    const { uid } = req.body || {};
    if (typeof uid !== "string" || !UID_PATTERN.test(uid)) {
      return res.status(400).json({ error: "uid is required" });
    }
    if (uid === admin.uid) return res.status(400).json({ error: "You cannot delete your own account." });
    try {
      const auth = getAdminAuth();
      try {
        const target = await auth.getUser(uid);
        if (target.customClaims?.superadmin === true) {
          return res.status(400).json({ error: "Remove main-admin rights first before deleting this account." });
        }
        await auth.deleteUser(uid);
      } catch (e: any) {
        if (e?.code !== "auth/user-not-found") throw e;
      }
      await getAdminDb().collection("users").doc(uid).delete();
      res.json({ success: true, uid });
    } catch (e: any) {
      console.error("[admin] delete failed:", e);
      res.status(500).json({ error: e?.message || "Failed to delete account" });
    }
  });

  // Grant / revoke main-admin rights
  app.post("/api/admin/main-admins", async (req, res) => {
    const admin = await requireMainAdmin(req, res);
    if (!admin) return;
    const { email, grant } = req.body || {};
    if (typeof email !== "string" || !email.includes("@") || typeof grant !== "boolean") {
      return res.status(400).json({ error: "email and grant(boolean) are required" });
    }
    try {
      const auth = getAdminAuth();
      const target = await auth.getUserByEmail(email.trim().toLowerCase());
      if (!grant && target.uid === admin.uid) {
        return res.status(400).json({ error: "You cannot remove your own main-admin rights." });
      }
      const claims: Record<string, any> = { ...(target.customClaims || {}) };
      if (grant) {
        claims.superadmin = true;
      } else {
        delete claims.superadmin;
        delete claims.isGlobalAdmin;
      }
      await auth.setCustomUserClaims(target.uid, claims);
      await auth.revokeRefreshTokens(target.uid);
      res.json({ success: true, uid: target.uid, email: target.email, isMainAdmin: grant });
    } catch (e: any) {
      const notFound = e?.code === "auth/user-not-found";
      res.status(notFound ? 404 : 500).json({ error: notFound ? "No user with that email. They must sign up first." : (e?.message || "Failed") });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });

  server.on("error", (err: any) => {
    console.error("Express server error:", err);
  });
}

process.on("uncaughtException", (err) => {
  console.error("Uncaught exception in server:", err);
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection in server:", reason);
});

startServer().catch((err) => {
  console.error("Failed to bootstrap server:", err);
  process.exit(1);
});
