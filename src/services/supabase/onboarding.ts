import { supabase } from './client';
import type { Database, DisabilityType, Json } from '../../types/database';

export type Guardian = Database['public']['Tables']['guardians']['Row'];
export type NgoAffiliation = Database['public']['Tables']['ngo_affiliations']['Row'];

export interface OnboardingPayload {
  disabilities: DisabilityType[];
  disability_notes?: string;
  phone?: string;
  date_of_birth?: string;
  guardian: {
    full_name: string;
    relationship: string;
    phone: string;
    email?: string;
    address?: string;
    id_proof_type?: string;
    id_proof_number?: string;
  };
  ngo: null | {
    affiliated_member: 'self' | 'guardian' | 'both';
    ngo_name: string;
    registration_number?: string;
    contact_person?: string;
    phone?: string;
    email?: string;
    office_address?: string;
    office_latitude?: number;
    office_longitude?: number;
    location_accuracy_m?: number;
    location_captured_at?: string;
  };
  consent: {
    terms_version: string;
    signer_name: string;
    signer_role: 'self' | 'guardian';
    signature_svg: string;
    device_info?: Record<string, unknown>;
  };
}

const MIGRATION_HINT =
  'The database is missing the onboarding tables. Run supabase/migrations/20261127000000_disability_onboarding.sql in the Supabase SQL Editor.';

export const onboardingService = {
  /** Saves disabilities, guardian, NGO and the signed consent in one transaction. */
  async complete(payload: OnboardingPayload): Promise<{ error: string | null }> {
    const { error } = await supabase.rpc('complete_onboarding', { payload: payload as unknown as Json });
    if (!error) return { error: null };
    const missing = /could not find the function|does not exist|schema cache/i.test(error.message);
    return { error: missing ? MIGRATION_HINT : error.message };
  },

  async getGuardian(userId: string): Promise<Guardian | null> {
    const { data } = await supabase.from('guardians').select('*').eq('user_id', userId).maybeSingle();
    return data ?? null;
  },

  async getNgo(userId: string): Promise<NgoAffiliation | null> {
    const { data } = await supabase.from('ngo_affiliations').select('*').eq('user_id', userId).maybeSingle();
    return data ?? null;
  },

  async updateDisabilities(userId: string, disabilities: DisabilityType[]): Promise<{ error: string | null }> {
    const { error } = await supabase.from('profiles').update({ disabilities }).eq('id', userId);
    if (!error) return { error: null };
    return { error: /column .*disabilities/i.test(error.message) ? MIGRATION_HINT : error.message };
  },
};
