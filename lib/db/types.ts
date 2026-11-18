
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "activity": {
                  Row: {
                    "action": string,"actor": string | null,"after": Json | null,"at": string,"before": Json | null,"id": number,"row_id": string,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor"?: string | null,"after"?: Json | null,"at"?: string,"before"?: Json | null,"id"?: never,"row_id": string,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor"?: string | null,"after"?: Json | null,"at"?: string,"before"?: Json | null,"id"?: never,"row_id"?: string,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"business_facts": {
                  Row: {
                    "city": string,"email": string,"facebook": string | null,"id": number,"instagram": string | null,"lat": number | null,"lng": number | null,"maps_url": string | null,"name": string,"phones": (string)[],"plus_code": string | null,"street": string | null,"tiktok": string | null,"updated_at": string,"updated_by": string | null,"version": number,"week": NonNullable<Json>,"whatsapp": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "city": string,"email": string,"facebook"?: string | null,"id"?: number,"instagram"?: string | null,"lat"?: number | null,"lng"?: number | null,"maps_url"?: string | null,"name": string,"phones"?: (string)[],"plus_code"?: string | null,"street"?: string | null,"tiktok"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"week": NonNullable<Json>,"whatsapp"?: string | null
                  }
                  Update: {
                    "city"?: string,"email"?: string,"facebook"?: string | null,"id"?: number,"instagram"?: string | null,"lat"?: number | null,"lng"?: number | null,"maps_url"?: string | null,"name"?: string,"phones"?: (string)[],"plus_code"?: string | null,"street"?: string | null,"tiktok"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"week"?: NonNullable<Json>,"whatsapp"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"clients": {
                  Row: {
                    "blocked": boolean,"city": string | null,"created_at": string,"email": string | null,"id": string,"kind": Database["public"]['Enums']["client_kind"],"lang": string,"name": string,"notes": string | null,"phone": string | null,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked"?: boolean,"city"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["client_kind"],"lang"?: string,"name": string,"notes"?: string | null,"phone"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "blocked"?: boolean,"city"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["client_kind"],"lang"?: string,"name"?: string,"notes"?: string | null,"phone"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"integration_events": {
                  Row: {
                    "at": string,"detail": NonNullable<Json>,"direction": string,"external_id": string | null,"id": number,"kind": string,"ok": boolean,"service": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"detail"?: NonNullable<Json>,"direction": string,"external_id"?: string | null,"id"?: never,"kind": string,"ok": boolean,"service": string
                  }
                  Update: {
                    "at"?: string,"detail"?: NonNullable<Json>,"direction"?: string,"external_id"?: string | null,"id"?: never,"kind"?: string,"ok"?: boolean,"service"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "active": boolean,"created_at": string,"full_name": string,"id": string,"role": Database["public"]['Enums']["app_role"],"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"full_name": string,"id": string,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"full_name"?: string,"id"?: string,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"rate_limits": {
                  Row: {
                    "hits": number,"key": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "hits": number,"key": string,"window_start": string
                  }
                  Update: {
                    "hits"?: number,"key"?: string,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"request_counters": {
                  Row: {
                    "last": number,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "last": number,"year": number
                  }
                  Update: {
                    "last"?: number,"year"?: number
                  }
                  Relationships: [
                    
                  ]
                },"request_events": {
                  Row: {
                    "actor": string | null,"at": string,"body": string | null,"id": number,"kind": Database["public"]['Enums']["event_kind"],"meta": Json | null,"outcome": Database["public"]['Enums']["call_outcome"] | null,"remind_at": string | null,"request_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor"?: string | null,"at"?: string,"body"?: string | null,"id"?: never,"kind": Database["public"]['Enums']["event_kind"],"meta"?: Json | null,"outcome"?: Database["public"]['Enums']["call_outcome"] | null,"remind_at"?: string | null,"request_id": string
                  }
                  Update: {
                    "actor"?: string | null,"at"?: string,"body"?: string | null,"id"?: never,"kind"?: Database["public"]['Enums']["event_kind"],"meta"?: Json | null,"outcome"?: Database["public"]['Enums']["call_outcome"] | null,"remind_at"?: string | null,"request_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "request_events_actor_fkey"
      columns: ["actor"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "request_events_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "request_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "request_events_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    }
                  ]
                },"requests": {
                  Row: {
                    "assigned_to": string | null,"city": string | null,"client_id": string,"created_at": string,"design": Json | null,"duplicate_of": string | null,"first_reply_at": string | null,"id": string,"lang": string,"message": string | null,"number": string,"reply_by": string | null,"source": Database["public"]['Enums']["request_source"],"status": Database["public"]['Enums']["request_status"],"topic": string | null,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"city"?: string | null,"client_id": string,"created_at"?: string,"design"?: Json | null,"duplicate_of"?: string | null,"first_reply_at"?: string | null,"id"?: string,"lang"?: string,"message"?: string | null,"number": string,"reply_by"?: string | null,"source": Database["public"]['Enums']["request_source"],"status"?: Database["public"]['Enums']["request_status"],"topic"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "assigned_to"?: string | null,"city"?: string | null,"client_id"?: string,"created_at"?: string,"design"?: Json | null,"duplicate_of"?: string | null,"first_reply_at"?: string | null,"id"?: string,"lang"?: string,"message"?: string | null,"number"?: string,"reply_by"?: string | null,"source"?: Database["public"]['Enums']["request_source"],"status"?: Database["public"]['Enums']["request_status"],"topic"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "requests_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requests_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requests_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "request_list"
      referencedColumns: ["client_id"]
    },{
      foreignKeyName: "requests_duplicate_of_fkey"
      columns: ["duplicate_of"]
isOneToOne: false
      referencedRelation: "request_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requests_duplicate_of_fkey"
      columns: ["duplicate_of"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "request_list": {
                  Row: {
                    "assigned_to": string | null,"city": string | null,"client_email": string | null,"client_id": string,"client_name": string,"client_phone": string | null,"created_at": string,"duplicate": boolean | null,"first_reply_at": string | null,"id": string,"number": string,"source": Database["public"]['Enums']["request_source"],"status": Database["public"]['Enums']["request_status"],"topic": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "requests_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "auth_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["app_role"]
                           },
"is_manager":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_team":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"submit_request":
{ Args: { "p": Json }; Returns: {
              "duplicate_of": string,"id": string,"number": string,"spam": boolean
            }[]
                           },
"take_rate_limit":
{ Args: { "p_key": string,"p_max": number,"p_window": string }; Returns: boolean
                           }
          }
          Enums: {
            "app_role": "manager"|"staff","call_outcome": "no_answer"|"call_back"|"quote_given"|"other","client_kind": "private"|"pro","event_kind": "whatsapp"|"call"|"email"|"note"|"status"|"assign"|"auto_reply","request_source": "configurator"|"contact"|"pro","request_status": "new"|"waiting"|"quoted"|"lost"|"spam"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "app_role": ["manager", "staff"],"call_outcome": ["no_answer", "call_back", "quote_given", "other"],"client_kind": ["private", "pro"],"event_kind": ["whatsapp", "call", "email", "note", "status", "assign", "auto_reply"],"request_source": ["configurator", "contact", "pro"],"request_status": ["new", "waiting", "quoted", "lost", "spam"]
          }
        }
} as const
