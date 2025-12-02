import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { z } from "zod";

export async function registerRoutes(app: Express): Promise<Server> {
  // Get all exercise completions
  app.get("/api/exercises/completions", async (_req, res) => {
    try {
      const completions = await storage.getExerciseCompletions();
      res.json(completions);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Toggle exercise completion
  app.post("/api/exercises/completions", async (req, res) => {
    try {
      const schema = z.object({
        day: z.string(),
        exerciseId: z.string(),
      });

      const { day, exerciseId } = schema.parse(req.body);
      const completion = await storage.toggleExerciseCompletion(day, exerciseId);
      res.json(completion);
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ error: error.errors });
      } else {
        res.status(500).json({ error: error.message });
      }
    }
  });

  // Get all schedule completions
  app.get("/api/schedule/completions", async (_req, res) => {
    try {
      const completions = await storage.getScheduleCompletions();
      res.json(completions);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Toggle schedule completion
  app.post("/api/schedule/completions", async (req, res) => {
    try {
      const schema = z.object({
        taskId: z.string(),
      });

      const { taskId } = schema.parse(req.body);
      const completion = await storage.toggleScheduleCompletion(taskId);
      res.json(completion);
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ error: error.errors });
      } else {
        res.status(500).json({ error: error.message });
      }
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
