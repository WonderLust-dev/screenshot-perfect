export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      allergies: {
        Row: {
          allergen: string
          created_at: string
          deleted_at: string | null
          id: string
          kind: Database["public"]["Enums"]["allergy_kind"]
          medical_profile_id: string
          owner_user_id: string
          reaction: string | null
          severity: string | null
          updated_at: string
        }
        Insert: {
          allergen: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind: Database["public"]["Enums"]["allergy_kind"]
          medical_profile_id: string
          owner_user_id: string
          reaction?: string | null
          severity?: string | null
          updated_at?: string
        }
        Update: {
          allergen?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["allergy_kind"]
          medical_profile_id?: string
          owner_user_id?: string
          reaction?: string | null
          severity?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "allergies_medical_profile_id_owner_user_id_fkey"
            columns: ["medical_profile_id", "owner_user_id"]
            isOneToOne: false
            referencedRelation: "medical_profiles"
            referencedColumns: ["id", "owner_user_id"]
          },
          {
            foreignKeyName: "allergies_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          actor_user_id: string | null
          changed_fields: string[]
          created_at: string
          id: string
          is_admin_event: boolean
          operation: string
          owner_user_id: string | null
          target_id: string | null
          target_table: string
        }
        Insert: {
          actor_user_id?: string | null
          changed_fields?: string[]
          created_at?: string
          id?: string
          is_admin_event?: boolean
          operation: string
          owner_user_id?: string | null
          target_id?: string | null
          target_table: string
        }
        Update: {
          actor_user_id?: string | null
          changed_fields?: string[]
          created_at?: string
          id?: string
          is_admin_event?: boolean
          operation?: string
          owner_user_id?: string | null
          target_id?: string | null
          target_table?: string
        }
        Relationships: []
      }
      conditions: {
        Row: {
          condition_name: string
          created_at: string
          deleted_at: string | null
          diagnosis_date: string | null
          id: string
          medical_profile_id: string
          notes: string | null
          owner_user_id: string
          updated_at: string
        }
        Insert: {
          condition_name: string
          created_at?: string
          deleted_at?: string | null
          diagnosis_date?: string | null
          id?: string
          medical_profile_id: string
          notes?: string | null
          owner_user_id: string
          updated_at?: string
        }
        Update: {
          condition_name?: string
          created_at?: string
          deleted_at?: string | null
          diagnosis_date?: string | null
          id?: string
          medical_profile_id?: string
          notes?: string | null
          owner_user_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conditions_medical_profile_id_owner_user_id_fkey"
            columns: ["medical_profile_id", "owner_user_id"]
            isOneToOne: false
            referencedRelation: "medical_profiles"
            referencedColumns: ["id", "owner_user_id"]
          },
          {
            foreignKeyName: "conditions_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      consents: {
        Row: {
          accepted_at: string | null
          consent_version: string
          created_at: string
          health_data_consent: boolean
          updated_at: string
          user_id: string
          withdrawn_at: string | null
        }
        Insert: {
          accepted_at?: string | null
          consent_version?: string
          created_at?: string
          health_data_consent?: boolean
          updated_at?: string
          user_id: string
          withdrawn_at?: string | null
        }
        Update: {
          accepted_at?: string | null
          consent_version?: string
          created_at?: string
          health_data_consent?: boolean
          updated_at?: string
          user_id?: string
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "consents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      departments: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      documents: {
        Row: {
          created_at: string
          deleted_at: string | null
          document_type: string
          family_member_id: string | null
          file_name: string
          id: string
          mime_type: string
          object_path: string
          owner_user_id: string
          size_bytes: number | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          document_type: string
          family_member_id?: string | null
          file_name: string
          id?: string
          mime_type: string
          object_path: string
          owner_user_id: string
          size_bytes?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          document_type?: string
          family_member_id?: string | null
          file_name?: string
          id?: string
          mime_type?: string
          object_path?: string
          owner_user_id?: string
          size_bytes?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_family_member_id_owner_user_id_fkey"
            columns: ["family_member_id", "owner_user_id"]
            isOneToOne: false
            referencedRelation: "family_members"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "documents_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      emergency_contacts: {
        Row: {
          created_at: string
          deleted_at: string | null
          family_member_id: string | null
          id: string
          name: string
          owner_user_id: string
          phone: string
          priority_order: number
          relation: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          family_member_id?: string | null
          id?: string
          name: string
          owner_user_id: string
          phone: string
          priority_order?: number
          relation?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          family_member_id?: string | null
          id?: string
          name?: string
          owner_user_id?: string
          phone?: string
          priority_order?: number
          relation?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emergency_contacts_family_member_id_owner_user_id_fkey"
            columns: ["family_member_id", "owner_user_id"]
            isOneToOne: false
            referencedRelation: "family_members"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "emergency_contacts_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          created_at: string
          deleted_at: string | null
          department: string | null
          designation: string | null
          email: string
          employee_id: string
          full_name: string
          id: string
          invited_at: string | null
          is_active: boolean
          joining_date: string | null
          location: string | null
          manager: string | null
          phone: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          department?: string | null
          designation?: string | null
          email: string
          employee_id: string
          full_name: string
          id?: string
          invited_at?: string | null
          is_active?: boolean
          joining_date?: string | null
          location?: string | null
          manager?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          department?: string | null
          designation?: string | null
          email?: string
          employee_id?: string
          full_name?: string
          id?: string
          invited_at?: string | null
          is_active?: boolean
          joining_date?: string | null
          location?: string | null
          manager?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      family_members: {
        Row: {
          blood_group: string | null
          created_at: string
          date_of_birth: string | null
          deleted_at: string | null
          full_name: string
          gender: string | null
          id: string
          is_dependent: boolean
          phone: string | null
          photo_path: string | null
          relation: Database["public"]["Enums"]["family_relation"]
          updated_at: string
          user_id: string
        }
        Insert: {
          blood_group?: string | null
          created_at?: string
          date_of_birth?: string | null
          deleted_at?: string | null
          full_name: string
          gender?: string | null
          id?: string
          is_dependent?: boolean
          phone?: string | null
          photo_path?: string | null
          relation: Database["public"]["Enums"]["family_relation"]
          updated_at?: string
          user_id: string
        }
        Update: {
          blood_group?: string | null
          created_at?: string
          date_of_birth?: string | null
          deleted_at?: string | null
          full_name?: string
          gender?: string | null
          id?: string
          is_dependent?: boolean
          phone?: string | null
          photo_path?: string | null
          relation?: Database["public"]["Enums"]["family_relation"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      field_visibility: {
        Row: {
          created_at: string
          deleted_at: string | null
          family_member_id: string | null
          field_key: string
          id: string
          is_visible_via_qr: boolean
          owner_user_id: string
          section: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          family_member_id?: string | null
          field_key: string
          id?: string
          is_visible_via_qr?: boolean
          owner_user_id: string
          section: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          family_member_id?: string | null
          field_key?: string
          id?: string
          is_visible_via_qr?: boolean
          owner_user_id?: string
          section?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "field_visibility_family_member_id_owner_user_id_fkey"
            columns: ["family_member_id", "owner_user_id"]
            isOneToOne: false
            referencedRelation: "family_members"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "field_visibility_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      insurance_policies: {
        Row: {
          card_document_id: string | null
          coverage: string | null
          created_at: string
          deleted_at: string | null
          family_member_id: string | null
          id: string
          owner_user_id: string
          policy_number: string | null
          provider: string | null
          tpa: string | null
          updated_at: string
          valid_from: string | null
          valid_until: string | null
        }
        Insert: {
          card_document_id?: string | null
          coverage?: string | null
          created_at?: string
          deleted_at?: string | null
          family_member_id?: string | null
          id?: string
          owner_user_id: string
          policy_number?: string | null
          provider?: string | null
          tpa?: string | null
          updated_at?: string
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          card_document_id?: string | null
          coverage?: string | null
          created_at?: string
          deleted_at?: string | null
          family_member_id?: string | null
          id?: string
          owner_user_id?: string
          policy_number?: string | null
          provider?: string | null
          tpa?: string | null
          updated_at?: string
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "insurance_policies_family_member_id_owner_user_id_fkey"
            columns: ["family_member_id", "owner_user_id"]
            isOneToOne: false
            referencedRelation: "family_members"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "insurance_policies_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      medical_devices: {
        Row: {
          created_at: string
          deleted_at: string | null
          device_name: string
          id: string
          implanted_on: string | null
          medical_profile_id: string
          notes: string | null
          owner_user_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          device_name: string
          id?: string
          implanted_on?: string | null
          medical_profile_id: string
          notes?: string | null
          owner_user_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          device_name?: string
          id?: string
          implanted_on?: string | null
          medical_profile_id?: string
          notes?: string | null
          owner_user_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "medical_devices_medical_profile_id_owner_user_id_fkey"
            columns: ["medical_profile_id", "owner_user_id"]
            isOneToOne: false
            referencedRelation: "medical_profiles"
            referencedColumns: ["id", "owner_user_id"]
          },
          {
            foreignKeyName: "medical_devices_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      medical_profiles: {
        Row: {
          alcohol_use: string | null
          blood_group: string | null
          created_at: string
          deleted_at: string | null
          disabilities: string | null
          dnr_instructions: string | null
          family_doctor_hospital: string | null
          family_doctor_name: string | null
          family_doctor_phone: string | null
          family_medical_history: string | null
          family_member_id: string | null
          gynecological_notes: string | null
          id: string
          mental_health_notes_ciphertext: string | null
          organ_donor_status: string | null
          owner_user_id: string
          preferred_hospital: string | null
          pregnancy_status: string | null
          rh_factor: string | null
          smoking_status: string | null
          updated_at: string
          vision_hearing_aids: string | null
        }
        Insert: {
          alcohol_use?: string | null
          blood_group?: string | null
          created_at?: string
          deleted_at?: string | null
          disabilities?: string | null
          dnr_instructions?: string | null
          family_doctor_hospital?: string | null
          family_doctor_name?: string | null
          family_doctor_phone?: string | null
          family_medical_history?: string | null
          family_member_id?: string | null
          gynecological_notes?: string | null
          id?: string
          mental_health_notes_ciphertext?: string | null
          organ_donor_status?: string | null
          owner_user_id: string
          preferred_hospital?: string | null
          pregnancy_status?: string | null
          rh_factor?: string | null
          smoking_status?: string | null
          updated_at?: string
          vision_hearing_aids?: string | null
        }
        Update: {
          alcohol_use?: string | null
          blood_group?: string | null
          created_at?: string
          deleted_at?: string | null
          disabilities?: string | null
          dnr_instructions?: string | null
          family_doctor_hospital?: string | null
          family_doctor_name?: string | null
          family_doctor_phone?: string | null
          family_medical_history?: string | null
          family_member_id?: string | null
          gynecological_notes?: string | null
          id?: string
          mental_health_notes_ciphertext?: string | null
          organ_donor_status?: string | null
          owner_user_id?: string
          preferred_hospital?: string | null
          pregnancy_status?: string | null
          rh_factor?: string | null
          smoking_status?: string | null
          updated_at?: string
          vision_hearing_aids?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "medical_profiles_family_member_id_owner_user_id_fkey"
            columns: ["family_member_id", "owner_user_id"]
            isOneToOne: false
            referencedRelation: "family_members"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "medical_profiles_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      medications: {
        Row: {
          created_at: string
          deleted_at: string | null
          dose: string | null
          end_date: string | null
          frequency: string | null
          id: string
          medical_profile_id: string
          name: string
          owner_user_id: string
          prescribing_doctor: string | null
          start_date: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          dose?: string | null
          end_date?: string | null
          frequency?: string | null
          id?: string
          medical_profile_id: string
          name: string
          owner_user_id: string
          prescribing_doctor?: string | null
          start_date?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          dose?: string | null
          end_date?: string | null
          frequency?: string | null
          id?: string
          medical_profile_id?: string
          name?: string
          owner_user_id?: string
          prescribing_doctor?: string | null
          start_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "medications_medical_profile_id_owner_user_id_fkey"
            columns: ["medical_profile_id", "owner_user_id"]
            isOneToOne: false
            referencedRelation: "medical_profiles"
            referencedColumns: ["id", "owner_user_id"]
          },
          {
            foreignKeyName: "medications_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          access_log_id: string | null
          body: string
          created_at: string
          deleted_at: string | null
          id: string
          notification_type: string
          read_at: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          access_log_id?: string | null
          body: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          notification_type: string
          read_at?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          access_log_id?: string | null
          body?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          notification_type?: string
          read_at?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_access_log_id_fkey"
            columns: ["access_log_id"]
            isOneToOne: false
            referencedRelation: "qr_access_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      personal_profiles: {
        Row: {
          alternate_phone: string | null
          created_at: string
          current_address: string | null
          date_of_birth: string | null
          deleted_at: string | null
          gender: string | null
          government_id_ciphertext: string | null
          government_id_last4: string | null
          height_cm: number | null
          id: string
          marital_status: string | null
          nationality: string | null
          permanent_address: string | null
          personal_email: string | null
          phone: string | null
          photo_path: string | null
          updated_at: string
          user_id: string
          weight_kg: number | null
        }
        Insert: {
          alternate_phone?: string | null
          created_at?: string
          current_address?: string | null
          date_of_birth?: string | null
          deleted_at?: string | null
          gender?: string | null
          government_id_ciphertext?: string | null
          government_id_last4?: string | null
          height_cm?: number | null
          id?: string
          marital_status?: string | null
          nationality?: string | null
          permanent_address?: string | null
          personal_email?: string | null
          phone?: string | null
          photo_path?: string | null
          updated_at?: string
          user_id: string
          weight_kg?: number | null
        }
        Update: {
          alternate_phone?: string | null
          created_at?: string
          current_address?: string | null
          date_of_birth?: string | null
          deleted_at?: string | null
          gender?: string | null
          government_id_ciphertext?: string | null
          government_id_last4?: string | null
          height_cm?: number | null
          id?: string
          marital_status?: string | null
          nationality?: string | null
          permanent_address?: string | null
          personal_email?: string | null
          phone?: string | null
          photo_path?: string | null
          updated_at?: string
          user_id?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "personal_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      procedures: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          medical_profile_id: string
          name: string
          notes: string | null
          occurred_on: string | null
          owner_user_id: string
          procedure_type: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          medical_profile_id: string
          name: string
          notes?: string | null
          occurred_on?: string | null
          owner_user_id: string
          procedure_type: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          medical_profile_id?: string
          name?: string
          notes?: string | null
          occurred_on?: string | null
          owner_user_id?: string
          procedure_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "procedures_medical_profile_id_owner_user_id_fkey"
            columns: ["medical_profile_id", "owner_user_id"]
            isOneToOne: false
            referencedRelation: "medical_profiles"
            referencedColumns: ["id", "owner_user_id"]
          },
          {
            foreignKeyName: "procedures_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          deleted_at: string | null
          display_name: string | null
          id: string
          preferred_language: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          deleted_at?: string | null
          display_name?: string | null
          id: string
          preferred_language?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          deleted_at?: string | null
          display_name?: string | null
          id?: string
          preferred_language?: string
          updated_at?: string
        }
        Relationships: []
      }
      qr_access_logs: {
        Row: {
          access_granted: boolean
          created_at: string
          device_info: string | null
          family_member_id: string | null
          fields_served: string[]
          hospital_name: string | null
          id: string
          owner_user_id: string
          qr_token_id: string | null
          reason: string | null
          request_ip: unknown
          scanned_at: string
        }
        Insert: {
          access_granted?: boolean
          created_at?: string
          device_info?: string | null
          family_member_id?: string | null
          fields_served?: string[]
          hospital_name?: string | null
          id?: string
          owner_user_id: string
          qr_token_id?: string | null
          reason?: string | null
          request_ip?: unknown
          scanned_at?: string
        }
        Update: {
          access_granted?: boolean
          created_at?: string
          device_info?: string | null
          family_member_id?: string | null
          fields_served?: string[]
          hospital_name?: string | null
          id?: string
          owner_user_id?: string
          qr_token_id?: string | null
          reason?: string | null
          request_ip?: unknown
          scanned_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "qr_access_logs_family_member_id_owner_user_id_fkey"
            columns: ["family_member_id", "owner_user_id"]
            isOneToOne: false
            referencedRelation: "family_members"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "qr_access_logs_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qr_access_logs_qr_token_id_fkey"
            columns: ["qr_token_id"]
            isOneToOne: false
            referencedRelation: "qr_tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      qr_field_visibility: {
        Row: {
          created_at: string
          family_member_id: string | null
          field_key: string
          id: string
          is_visible: boolean
          owner_user_id: string
          qr_token_id: string
          section: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          family_member_id?: string | null
          field_key: string
          id?: string
          is_visible?: boolean
          owner_user_id: string
          qr_token_id: string
          section: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          family_member_id?: string | null
          field_key?: string
          id?: string
          is_visible?: boolean
          owner_user_id?: string
          qr_token_id?: string
          section?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "qr_field_visibility_family_member_id_owner_user_id_fkey"
            columns: ["family_member_id", "owner_user_id"]
            isOneToOne: false
            referencedRelation: "family_members"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "qr_field_visibility_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qr_field_visibility_qr_token_id_owner_user_id_fkey"
            columns: ["qr_token_id", "owner_user_id"]
            isOneToOne: false
            referencedRelation: "qr_tokens"
            referencedColumns: ["id", "owner_user_id"]
          },
        ]
      }
      qr_tokens: {
        Row: {
          created_at: string
          deleted_at: string | null
          expires_at: string | null
          family_member_id: string | null
          id: string
          last_scanned_at: string | null
          max_scans: number | null
          mode: Database["public"]["Enums"]["qr_link_mode"]
          owner_user_id: string
          pin_attempt_count: number
          pin_hash: string | null
          pin_locked_until: string | null
          pin_salt: string | null
          revoked_at: string | null
          scan_count: number
          token_hash: string
          updated_at: string
          visibility_profile: Database["public"]["Enums"]["visibility_preset"]
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          expires_at?: string | null
          family_member_id?: string | null
          id?: string
          last_scanned_at?: string | null
          max_scans?: number | null
          mode?: Database["public"]["Enums"]["qr_link_mode"]
          owner_user_id: string
          pin_attempt_count?: number
          pin_hash?: string | null
          pin_locked_until?: string | null
          pin_salt?: string | null
          revoked_at?: string | null
          scan_count?: number
          token_hash: string
          updated_at?: string
          visibility_profile?: Database["public"]["Enums"]["visibility_preset"]
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          expires_at?: string | null
          family_member_id?: string | null
          id?: string
          last_scanned_at?: string | null
          max_scans?: number | null
          mode?: Database["public"]["Enums"]["qr_link_mode"]
          owner_user_id?: string
          pin_attempt_count?: number
          pin_hash?: string | null
          pin_locked_until?: string | null
          pin_salt?: string | null
          revoked_at?: string | null
          scan_count?: number
          token_hash?: string
          updated_at?: string
          visibility_profile?: Database["public"]["Enums"]["visibility_preset"]
        }
        Relationships: [
          {
            foreignKeyName: "qr_tokens_family_member_id_owner_user_id_fkey"
            columns: ["family_member_id", "owner_user_id"]
            isOneToOne: false
            referencedRelation: "family_members"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "qr_tokens_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      vaccinations: {
        Row: {
          administered_on: string | null
          created_at: string
          deleted_at: string | null
          dose_number: string | null
          id: string
          medical_profile_id: string
          notes: string | null
          owner_user_id: string
          updated_at: string
          vaccine: string
        }
        Insert: {
          administered_on?: string | null
          created_at?: string
          deleted_at?: string | null
          dose_number?: string | null
          id?: string
          medical_profile_id: string
          notes?: string | null
          owner_user_id: string
          updated_at?: string
          vaccine: string
        }
        Update: {
          administered_on?: string | null
          created_at?: string
          deleted_at?: string | null
          dose_number?: string | null
          id?: string
          medical_profile_id?: string
          notes?: string | null
          owner_user_id?: string
          updated_at?: string
          vaccine?: string
        }
        Relationships: [
          {
            foreignKeyName: "vaccinations_medical_profile_id_owner_user_id_fkey"
            columns: ["medical_profile_id", "owner_user_id"]
            isOneToOne: false
            referencedRelation: "medical_profiles"
            referencedColumns: ["id", "owner_user_id"]
          },
          {
            foreignKeyName: "vaccinations_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      consume_qr_token: {
        Args: { _token_hash: string }
        Returns: {
          family_member_id: string
          id: string
          max_scans: number
          mode: Database["public"]["Enums"]["qr_link_mode"]
          owner_user_id: string
          pin_attempt_count: number
          pin_hash: string
          pin_locked_until: string
          pin_salt: string
          scan_count: number
          visibility_profile: Database["public"]["Enums"]["visibility_preset"]
        }[]
      }
      has_health_consent: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      record_qr_pin_attempt: {
        Args: { _succeeded: boolean; _token_id: string }
        Returns: boolean
      }
    }
    Enums: {
      allergy_kind: "drug" | "food" | "environmental" | "other"
      app_role: "super_admin" | "admin" | "employee" | "hospital_viewer"
      family_relation:
        | "spouse"
        | "child"
        | "father"
        | "mother"
        | "sibling"
        | "other"
      qr_link_mode: "emergency" | "hospital_visit"
      visibility_preset:
        | "emergency_only"
        | "standard_hospital_visit"
        | "full_disclosure"
        | "custom"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      allergy_kind: ["drug", "food", "environmental", "other"],
      app_role: ["super_admin", "admin", "employee", "hospital_viewer"],
      family_relation: [
        "spouse",
        "child",
        "father",
        "mother",
        "sibling",
        "other",
      ],
      qr_link_mode: ["emergency", "hospital_visit"],
      visibility_preset: [
        "emergency_only",
        "standard_hospital_visit",
        "full_disclosure",
        "custom",
      ],
    },
  },
} as const
