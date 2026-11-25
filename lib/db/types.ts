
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
                },"leads": {
                  Row: {
                    "id": string,"created_at": string,"kind": string,"name": string | null,"phone": string | null,"message": string | null,"upload": string | null,"analysis": Json | null,"handled": boolean,"version": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"created_at"?: string,"kind": string,"name"?: string | null,"phone"?: string | null,"message"?: string | null,"upload"?: string | null,"analysis"?: Json | null,"handled"?: boolean,"version"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "id"?: string,"created_at"?: string,"kind"?: string,"name"?: string | null,"phone"?: string | null,"message"?: string | null,"upload"?: string | null,"analysis"?: Json | null,"handled"?: boolean,"version"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"shop_orders": {
                  Row: {
                    "id": string,"ref": string,"created_at": string,"status": Database["public"]['Enums']["shop_order_status"],"payment_method": string,"payment_status": Database["public"]['Enums']["shop_payment_status"],"lang": string,"customer_name": string,"phone": string,"email": string | null,"city": string,"address": string | null,"zone": string,"note": string | null,"lines": NonNullable<Json>,"subtotal": number,"delivery": number,"total": number,"deposit": number,"paid": number,"has_estimate": boolean,"source": string | null,"staff_note": string | null,"version": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"ref": string,"created_at"?: string,"status"?: Database["public"]['Enums']["shop_order_status"],"payment_method": string,"payment_status"?: Database["public"]['Enums']["shop_payment_status"],"lang"?: string,"customer_name": string,"phone": string,"email"?: string | null,"city": string,"address"?: string | null,"zone": string,"note"?: string | null,"lines": NonNullable<Json>,"subtotal": number,"delivery": number,"total": number,"deposit"?: number,"paid"?: number,"has_estimate"?: boolean,"source"?: string | null,"staff_note"?: string | null,"version"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "id"?: string,"ref"?: string,"created_at"?: string,"status"?: Database["public"]['Enums']["shop_order_status"],"payment_method"?: string,"payment_status"?: Database["public"]['Enums']["shop_payment_status"],"lang"?: string,"customer_name"?: string,"phone"?: string,"email"?: string | null,"city"?: string,"address"?: string | null,"zone"?: string,"note"?: string | null,"lines"?: NonNullable<Json>,"subtotal"?: number,"delivery"?: number,"total"?: number,"deposit"?: number,"paid"?: number,"has_estimate"?: boolean,"source"?: string | null,"staff_note"?: string | null,"version"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"products": {
                  Row: {
                    "id": string,"slug": string,"category": string,"position": number,"active": boolean,"featured": boolean,"data": NonNullable<Json>,"created_at": string,"version": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"slug": string,"category": string,"position"?: number,"active"?: boolean,"featured"?: boolean,"data": NonNullable<Json>,"created_at"?: string,"version"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "id"?: string,"slug"?: string,"category"?: string,"position"?: number,"active"?: boolean,"featured"?: boolean,"data"?: NonNullable<Json>,"created_at"?: string,"version"?: number,"updated_at"?: string,"updated_by"?: string | null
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
                },"shop_reviews": {
                  Row: {
                    "id": string,"created_at": string,"author": string,"city": string | null,"rating": number,"body": string,"product_slug": string | null,"photo": string | null,"published": boolean,"version": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"created_at"?: string,"author": string,"city"?: string | null,"rating": number,"body": string,"product_slug"?: string | null,"photo"?: string | null,"published"?: boolean,"version"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "id"?: string,"created_at"?: string,"author"?: string,"city"?: string | null,"rating"?: number,"body"?: string,"product_slug"?: string | null,"photo"?: string | null,"published"?: boolean,"version"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"shop_settings": {
                  Row: {
                    "id": number,"data": NonNullable<Json>,"version": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: number,"data"?: NonNullable<Json>,"version"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "id"?: number,"data"?: NonNullable<Json>,"version"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "auth_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["app_role"]
                           },
"is_manager":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           }
          }
          Enums: {
            "app_role": "manager"|"staff","shop_order_status": "new"|"confirmed"|"deposit_paid"|"in_production"|"ready"|"delivered"|"cancelled","shop_payment_status": "unpaid"|"deposit_paid"|"paid"|"refunded"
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
            "app_role": ["manager", "staff"],"shop_order_status": ["new","confirmed","deposit_paid","in_production","ready","delivered","cancelled"],"shop_payment_status": ["unpaid","deposit_paid","paid","refunded"]
          }
        }
} as const
