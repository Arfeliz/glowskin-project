import type { Request, Response } from "express";
import { supabase } from "../config/supabase";

export async function getDependencyHealth(_req: Request, res: Response): Promise<void> {
  const { error } = await supabase.from("config").select("key").limit(1);

  if (error) {
    res.status(503).json({ status: "degraded", database: "unavailable" });
    return;
  }

  res.json({ status: "ok", database: "ok" });
}
