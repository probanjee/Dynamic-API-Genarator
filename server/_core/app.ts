import express, { type Express } from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import * as db from "../db";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";

export function createApp(): Express {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  app.get("/api/artifacts/:id", async (req, res) => {
    const artifact = await db.getGeneratedArtifactById(req.params.id);
    if (!artifact || !artifact.content) {
      res.status(404).send("Artifact not found");
      return;
    }

    const filename = artifact.fileKey.split("/").pop() || `artifact.${artifact.format}`;
    const contentType =
      artifact.format === "json"
        ? "application/json; charset=utf-8"
        : artifact.format === "yaml"
          ? "application/yaml; charset=utf-8"
          : "text/plain; charset=utf-8";

    res.setHeader("Content-Type", contentType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename.replace(/"/g, "")}"`
    );
    res.send(artifact.content);
  });

  registerStorageProxy(app);
  registerOAuthRoutes(app);

  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );

  return app;
}
