import { 
  type ExerciseCompletion, 
  type InsertExerciseCompletion,
  type ScheduleCompletion,
  type InsertScheduleCompletion
} from "@shared/schema";
import { randomUUID } from "crypto";
import { readFileSync, writeFileSync, existsSync, renameSync } from "fs";
import { join } from "path";

const DATA_FILE = join(process.cwd(), "storage-data.json");
const TEMP_FILE = join(process.cwd(), "storage-data.tmp.json");

interface StorageData {
  exerciseCompletions: Record<string, ExerciseCompletion>;
  scheduleCompletions: Record<string, ScheduleCompletion>;
}

// Proper mutex for serializing operations
class Mutex {
  private queue = Promise.resolve();

  async runExclusive<T>(callback: () => T | Promise<T>): Promise<T> {
    const release = await this.acquire();
    try {
      return await callback();
    } finally {
      release();
    }
  }

  private async acquire(): Promise<() => void> {
    let release: () => void;
    const nextInQueue = new Promise<void>(resolve => {
      release = resolve;
    });

    const currentQueue = this.queue;
    this.queue = this.queue.then(() => nextInQueue);

    await currentQueue;
    return release!;
  }
}

export interface IStorage {
  // Exercise completions
  getExerciseCompletions(userId?: string): Promise<ExerciseCompletion[]>;
  getExerciseCompletion(day: string, exerciseId: string, userId?: string): Promise<ExerciseCompletion | undefined>;
  toggleExerciseCompletion(day: string, exerciseId: string, userId?: string): Promise<ExerciseCompletion>;
  
  // Schedule completions
  getScheduleCompletions(userId?: string): Promise<ScheduleCompletion[]>;
  getScheduleCompletion(taskId: string, userId?: string): Promise<ScheduleCompletion | undefined>;
  toggleScheduleCompletion(taskId: string, userId?: string): Promise<ScheduleCompletion>;
}

export class MemStorage implements IStorage {
  private exerciseCompletions: Map<string, ExerciseCompletion>;
  private scheduleCompletions: Map<string, ScheduleCompletion>;
  private mutex = new Mutex();

  constructor() {
    this.exerciseCompletions = new Map();
    this.scheduleCompletions = new Map();
    this.loadFromFile();
  }

  private loadFromFile() {
    try {
      if (existsSync(DATA_FILE)) {
        const data: StorageData = JSON.parse(readFileSync(DATA_FILE, 'utf-8'));
        
        // Load exercise completions
        Object.entries(data.exerciseCompletions || {}).forEach(([id, completion]) => {
          this.exerciseCompletions.set(id, {
            ...completion,
            completedAt: completion.completedAt ? new Date(completion.completedAt) : null,
          });
        });

        // Load schedule completions
        Object.entries(data.scheduleCompletions || {}).forEach(([id, completion]) => {
          this.scheduleCompletions.set(id, {
            ...completion,
            completedAt: completion.completedAt ? new Date(completion.completedAt) : null,
          });
        });
      }
    } catch (error) {
      console.error("Error loading data from file:", error);
    }
  }

  private saveToFileSync() {
    try {
      const data: StorageData = {
        exerciseCompletions: Object.fromEntries(this.exerciseCompletions),
        scheduleCompletions: Object.fromEntries(this.scheduleCompletions),
      };
      
      // Atomic write: write to temp file, then rename
      writeFileSync(TEMP_FILE, JSON.stringify(data, null, 2), 'utf-8');
      renameSync(TEMP_FILE, DATA_FILE);
    } catch (error) {
      console.error("Error saving data to file:", error);
      throw error;
    }
  }

  // Exercise completion methods
  async getExerciseCompletions(userId = "default-user"): Promise<ExerciseCompletion[]> {
    return Array.from(this.exerciseCompletions.values()).filter(
      completion => completion.userId === userId
    );
  }

  async getExerciseCompletion(day: string, exerciseId: string, userId = "default-user"): Promise<ExerciseCompletion | undefined> {
    return Array.from(this.exerciseCompletions.values()).find(
      completion => 
        completion.userId === userId && 
        completion.day === day && 
        completion.exerciseId === exerciseId
    );
  }

  async toggleExerciseCompletion(day: string, exerciseId: string, userId = "default-user"): Promise<ExerciseCompletion> {
    return this.mutex.runExclusive(async () => {
      const existing = await this.getExerciseCompletion(day, exerciseId, userId);
      
      let result: ExerciseCompletion;
      if (existing) {
        // Toggle the completion status
        result = {
          ...existing,
          completed: !existing.completed,
          completedAt: !existing.completed ? new Date() : null,
        };
        this.exerciseCompletions.set(existing.id, result);
      } else {
        // Create new completion record
        const id = randomUUID();
        result = {
          id,
          userId,
          day,
          exerciseId,
          completed: true,
          completedAt: new Date(),
        };
        this.exerciseCompletions.set(id, result);
      }
      
      // Save to file before releasing the lock
      this.saveToFileSync();
      return result;
    });
  }

  // Schedule completion methods
  async getScheduleCompletions(userId = "default-user"): Promise<ScheduleCompletion[]> {
    return Array.from(this.scheduleCompletions.values()).filter(
      completion => completion.userId === userId
    );
  }

  async getScheduleCompletion(taskId: string, userId = "default-user"): Promise<ScheduleCompletion | undefined> {
    return Array.from(this.scheduleCompletions.values()).find(
      completion => 
        completion.userId === userId && 
        completion.taskId === taskId
    );
  }

  async toggleScheduleCompletion(taskId: string, userId = "default-user"): Promise<ScheduleCompletion> {
    return this.mutex.runExclusive(async () => {
      const existing = await this.getScheduleCompletion(taskId, userId);
      
      let result: ScheduleCompletion;
      if (existing) {
        // Toggle the completion status
        result = {
          ...existing,
          completed: !existing.completed,
          completedAt: !existing.completed ? new Date() : null,
        };
        this.scheduleCompletions.set(existing.id, result);
      } else {
        // Create new completion record
        const id = randomUUID();
        result = {
          id,
          userId,
          taskId,
          completed: true,
          completedAt: new Date(),
        };
        this.scheduleCompletions.set(id, result);
      }
      
      // Save to file before releasing the lock
      this.saveToFileSync();
      return result;
    });
  }
}

export const storage = new MemStorage();
