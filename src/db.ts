import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface PerformanceRecord {
  url: string;
  analyzed_at: string;
  performance_score: number;
}

let client: SupabaseClient | null = null;

/** Supabase is optional: without credentials the app still runs, just without history. */
const getClient = (): SupabaseClient | null => {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  client = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  return client;
};

export const isDbConfigured = () => getClient() !== null;

export const testConnection = async (): Promise<boolean> => {
  const supabase = getClient();
  if (!supabase) {
    console.warn('Supabase not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY) - history disabled');
    return false;
  }
  const { error } = await supabase.from('performance_reports').select('url').limit(1);
  if (error) {
    console.error('Database connection failed:', error.message);
    return false;
  }
  console.log('Database connected successfully');
  return true;
};

export const insertLighthouseRun = async (url: string, performanceScore: number) => {
  const supabase = getClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('performance_reports')
    .insert([{ url, analyzed_at: new Date().toISOString(), performance_score: performanceScore }])
    .select();
  if (error) throw new Error(`Error inserting lighthouse run: ${error.message}`);
  return data?.[0] ?? null;
};

export const getRunsByUrl = async (url: string): Promise<PerformanceRecord[]> => {
  const supabase = getClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('performance_reports')
    .select('url, analyzed_at, performance_score')
    .eq('url', url)
    .order('analyzed_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(`Error fetching runs: ${error.message}`);
  return data ?? [];
};
