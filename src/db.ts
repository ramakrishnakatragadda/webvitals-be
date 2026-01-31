import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

export const testConnection = async () => {
  try {
    const { error } = await supabase
      .from('performance_reports')
      .select('count')
      .limit(1);

    if (error) throw error;

    console.log('Database connected successfully');
    return true;
  } catch (error) {
    console.error('Database connection failed:', error);
    return false;
  }
}

export const insertLighthouseRun = async (url: string, performanceScore: number) => {
  try {
    const { data, error } = await supabase
      .from('performance_reports')
      .insert([
        {
          url,
          analyzed_at: new Date().toISOString(),
          performance_score: performanceScore,
        },
      ])
      .select();

    if (error) throw error;

    return data[0];
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('Error inserting lighthouse run:', errorMessage);
    throw error;
  }
}

export const getRunsByUrl = async (url: string) => {
  try {
    const { data, error } = await supabase
      .from('performance_reports')
      .select('*')
      .eq('url', url)
      .order('analyzed_at', { ascending: false });

    if (error) throw error;

    return data;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('Error fetching runs:', errorMessage);
    throw error;
  }
}
