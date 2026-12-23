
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
                    "action": string,"actor": string | null,"after": Json | null,"at": string,"before": Json | null,"id": number,"row_id": string,"table_name": string,"via": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor"?: string | null,"after"?: Json | null,"at"?: string,"before"?: Json | null,"id"?: never,"row_id": string,"table_name": string,"via"?: string
                  }
                  Update: {
                    "action"?: string,"actor"?: string | null,"after"?: Json | null,"at"?: string,"before"?: Json | null,"id"?: never,"row_id"?: string,"table_name"?: string,"via"?: string
                  }
                  Relationships: [
                    
                  ]
                },"admin_prefs": {
                  Row: {
                    "lang": string | null,"nav": NonNullable<Json>,"onboarding": NonNullable<Json>,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "lang"?: string | null,"nav"?: NonNullable<Json>,"onboarding"?: NonNullable<Json>,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "lang"?: string | null,"nav"?: NonNullable<Json>,"onboarding"?: NonNullable<Json>,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"admin_views": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"owner_id": string,"page": string,"position": number,"query": Json,"shared": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"owner_id"?: string,"page": string,"position"?: number,"query": Json,"shared"?: boolean
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"owner_id"?: string,"page"?: string,"position"?: number,"query"?: Json,"shared"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"aftersales_cases": {
                  Row: {
                    "cost_c": number,"created_at": string,"created_by": string | null,"delivered_on": string,"description": string,"id": string,"kind": string,"number": string,"order_id": string,"photos": (string)[],"resolution": string | null,"resolved_at": string | null,"status": string,"updated_at": string,"updated_by": string | null,"version": number,"warranty_until": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_c"?: number,"created_at"?: string,"created_by"?: string | null,"delivered_on": string,"description": string,"id"?: string,"kind": string,"number": string,"order_id": string,"photos"?: (string)[],"resolution"?: string | null,"resolved_at"?: string | null,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"warranty_until": string
                  }
                  Update: {
                    "cost_c"?: number,"created_at"?: string,"created_by"?: string | null,"delivered_on"?: string,"description"?: string,"id"?: string,"kind"?: string,"number"?: string,"order_id"?: string,"photos"?: (string)[],"resolution"?: string | null,"resolved_at"?: string | null,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"warranty_until"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "aftersales_cases_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "aftersales_cases_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "aftersales_cases_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "aftersales_cases_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "production_board"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_jobs": {
                  Row: {
                    "attempts": number,"created_at": string,"created_by": string | null,"error": string | null,"finished_at": string | null,"id": string,"input": NonNullable<Json>,"kind": string,"model": string | null,"provider": string | null,"result_url": string | null,"started_at": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"created_by"?: string | null,"error"?: string | null,"finished_at"?: string | null,"id"?: string,"input": NonNullable<Json>,"kind": string,"model"?: string | null,"provider"?: string | null,"result_url"?: string | null,"started_at"?: string | null,"status"?: string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"created_by"?: string | null,"error"?: string | null,"finished_at"?: string | null,"id"?: string,"input"?: NonNullable<Json>,"kind"?: string,"model"?: string | null,"provider"?: string | null,"result_url"?: string | null,"started_at"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_jobs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_prompts": {
                  Row: {
                    "body": string,"id": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"id": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "body"?: string,"id"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"appointment_photos": {
                  Row: {
                    "appointment_id": string,"created_at": string,"created_by": string | null,"id": string,"path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"path": string
                  }
                  Update: {
                    "appointment_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointment_photos_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointment_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointment_photos_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointment_photos_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"appointments": {
                  Row: {
                    "address": string | null,"cancelled_at": string | null,"city": string | null,"client_id": string,"created_at": string,"created_by": string | null,"done_at": string | null,"id": string,"kind": Database["public"]['Enums']["appointment_kind"],"measures": Json | null,"minutes": number,"note": string | null,"report": string | null,"request_id": string | null,"staff_id": string | null,"starts_at": string,"status": Database["public"]['Enums']["appointment_status"],"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"cancelled_at"?: string | null,"city"?: string | null,"client_id": string,"created_at"?: string,"created_by"?: string | null,"done_at"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["appointment_kind"],"measures"?: Json | null,"minutes"?: number,"note"?: string | null,"report"?: string | null,"request_id"?: string | null,"staff_id"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["appointment_status"],"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "address"?: string | null,"cancelled_at"?: string | null,"city"?: string | null,"client_id"?: string,"created_at"?: string,"created_by"?: string | null,"done_at"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["appointment_kind"],"measures"?: Json | null,"minutes"?: number,"note"?: string | null,"report"?: string | null,"request_id"?: string | null,"staff_id"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["appointment_status"],"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["client_id"]
    },{
      foreignKeyName: "appointments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "quote_list"
      referencedColumns: ["client_id"]
    },{
      foreignKeyName: "appointments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "request_list"
      referencedColumns: ["client_id"]
    },{
      foreignKeyName: "appointments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "request_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"assistant_attachments": {
                  Row: {
                    "conversation_id": string,"created_at": string,"height": number,"id": string,"path": string,"reading": string | null,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "conversation_id": string,"created_at"?: string,"height": number,"id"?: string,"path": string,"reading"?: string | null,"width": number
                  }
                  Update: {
                    "conversation_id"?: string,"created_at"?: string,"height"?: number,"id"?: string,"path"?: string,"reading"?: string | null,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "assistant_attachments_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "assistant_conversations"
      referencedColumns: ["id"]
    }
                  ]
                },"assistant_conversations": {
                  Row: {
                    "closed_at": string | null,"created_at": string,"id": string,"model": string,"owner_id": string,"prompt_version": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"created_at"?: string,"id"?: string,"model": string,"owner_id": string,"prompt_version": string,"title": string
                  }
                  Update: {
                    "closed_at"?: string | null,"created_at"?: string,"id"?: string,"model"?: string,"owner_id"?: string,"prompt_version"?: string,"title"?: string
                  }
                  Relationships: [
                    
                  ]
                },"assistant_messages": {
                  Row: {
                    "content": NonNullable<Json>,"conversation_id": string,"created_at": string,"id": number,"role": string,"seq": number
                  }
                  ComputedFields: never
                  Insert: {
                    "content": NonNullable<Json>,"conversation_id": string,"created_at"?: string,"id"?: never,"role": string,"seq": number
                  }
                  Update: {
                    "content"?: NonNullable<Json>,"conversation_id"?: string,"created_at"?: string,"id"?: never,"role"?: string,"seq"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "assistant_messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "assistant_conversations"
      referencedColumns: ["id"]
    }
                  ]
                },"assistant_settings": {
                  Row: {
                    "company_day_cents": number,"id": number,"mad_per_usd_c": number,"month_cents": number,"person_day_cents": number,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "company_day_cents"?: number,"id"?: number,"mad_per_usd_c"?: number,"month_cents"?: number,"person_day_cents"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "company_day_cents"?: number,"id"?: number,"mad_per_usd_c"?: number,"month_cents"?: number,"person_day_cents"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"assistant_usage": {
                  Row: {
                    "at": string,"cache_read_tokens": number,"cache_write_tokens": number,"conversation_id": string | null,"cost_microusd": number,"id": string,"input_tokens": number,"latency_ms": number | null,"model": string,"output_tokens": number,"person_id": string | null,"state": string,"stop_reason": string | null,"tools": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"cache_read_tokens"?: number,"cache_write_tokens"?: number,"conversation_id"?: string | null,"cost_microusd": number,"id"?: string,"input_tokens"?: number,"latency_ms"?: number | null,"model": string,"output_tokens"?: number,"person_id"?: string | null,"state"?: string,"stop_reason"?: string | null,"tools"?: (string)[]
                  }
                  Update: {
                    "at"?: string,"cache_read_tokens"?: number,"cache_write_tokens"?: number,"conversation_id"?: string | null,"cost_microusd"?: number,"id"?: string,"input_tokens"?: number,"latency_ms"?: number | null,"model"?: string,"output_tokens"?: number,"person_id"?: string | null,"state"?: string,"stop_reason"?: string | null,"tools"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "assistant_usage_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "assistant_conversations"
      referencedColumns: ["id"]
    }
                  ]
                },"automation_sends": {
                  Row: {
                    "at": string,"detail": Json | null,"id": number,"key": string,"ok": boolean | null,"subject": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"detail"?: Json | null,"id"?: never,"key": string,"ok"?: boolean | null,"subject": string
                  }
                  Update: {
                    "at"?: string,"detail"?: Json | null,"id"?: never,"key"?: string,"ok"?: boolean | null,"subject"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "automation_sends_key_fkey"
      columns: ["key"]
isOneToOne: false
      referencedRelation: "automations"
      referencedColumns: ["id"]
    }
                  ]
                },"automations": {
                  Row: {
                    "enabled": boolean,"id": string,"updated_at": string,"updated_by": string | null,"version": number,"wait": number
                  }
                  ComputedFields: never
                  Insert: {
                    "enabled"?: boolean,"id": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"wait"?: number
                  }
                  Update: {
                    "enabled"?: boolean,"id"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"wait"?: number
                  }
                  Relationships: [
                    
                  ]
                },"business_facts": {
                  Row: {
                    "city": string,"email": string,"facebook": string | null,"hero_film": string | null,"id": number,"instagram": string | null,"lat": number | null,"lng": number | null,"maps_url": string | null,"name": string,"phones": (string)[],"plus_code": string | null,"street": string | null,"tiktok": string | null,"updated_at": string,"updated_by": string | null,"version": number,"week": NonNullable<Json>,"whatsapp": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "city": string,"email": string,"facebook"?: string | null,"hero_film"?: string | null,"id"?: number,"instagram"?: string | null,"lat"?: number | null,"lng"?: number | null,"maps_url"?: string | null,"name": string,"phones"?: (string)[],"plus_code"?: string | null,"street"?: string | null,"tiktok"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"week": NonNullable<Json>,"whatsapp"?: string | null
                  }
                  Update: {
                    "city"?: string,"email"?: string,"facebook"?: string | null,"hero_film"?: string | null,"id"?: number,"instagram"?: string | null,"lat"?: number | null,"lng"?: number | null,"maps_url"?: string | null,"name"?: string,"phones"?: (string)[],"plus_code"?: string | null,"street"?: string | null,"tiktok"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"week"?: NonNullable<Json>,"whatsapp"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"client_links": {
                  Row: {
                    "created_at": string,"expires_at": string | null,"id": string,"quote_id": string | null,"request_id": string | null,"token": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_at"?: string | null,"id"?: string,"quote_id"?: string | null,"request_id"?: string | null,"token": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"expires_at"?: string | null,"id"?: string,"quote_id"?: string | null,"request_id"?: string | null,"token"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_links_quote_id_fkey"
      columns: ["quote_id"]
isOneToOne: true
      referencedRelation: "quote_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_links_quote_id_fkey"
      columns: ["quote_id"]
isOneToOne: true
      referencedRelation: "quotes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_links_request_id_fkey"
      columns: ["request_id"]
isOneToOne: true
      referencedRelation: "request_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_links_request_id_fkey"
      columns: ["request_id"]
isOneToOne: true
      referencedRelation: "requests"
      referencedColumns: ["id"]
    }
                  ]
                },"clients": {
                  Row: {
                    "blocked": boolean,"city": string | null,"created_at": string,"demo": boolean,"email": string | null,"id": string,"kind": Database["public"]['Enums']["client_kind"],"lang": string,"name": string,"notes": string | null,"phone": string | null,"phone_key": string | null,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked"?: boolean,"city"?: string | null,"created_at"?: string,"demo"?: boolean,"email"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["client_kind"],"lang"?: string,"name": string,"notes"?: string | null,"phone"?: string | null,"phone_key"?: never,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "blocked"?: boolean,"city"?: string | null,"created_at"?: string,"demo"?: boolean,"email"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["client_kind"],"lang"?: string,"name"?: string,"notes"?: string | null,"phone"?: string | null,"phone_key"?: never,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"design_versions": {
                  Row: {
                    "created_at": string,"design_id": string,"document": Json,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"design_id": string,"document": Json,"version": number
                  }
                  Update: {
                    "created_at"?: string,"design_id"?: string,"document"?: Json,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "design_versions_design_id_fkey"
      columns: ["design_id"]
isOneToOne: false
      referencedRelation: "designs"
      referencedColumns: ["id"]
    }
                  ]
                },"designs": {
                  Row: {
                    "contact": string | null,"created_at": string,"document": Json,"id": string,"token": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contact"?: string | null,"created_at"?: string,"document": Json,"id"?: string,"token": string,"updated_at"?: string
                  }
                  Update: {
                    "contact"?: string | null,"created_at"?: string,"document"?: Json,"id"?: string,"token"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"demo_run": {
                  Row: {
                    "ends_at": string,"id": number,"loaded_at": string,"set_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ends_at": string,"id"?: number,"loaded_at"?: string,"set_by"?: string | null
                  }
                  Update: {
                    "ends_at"?: string,"id"?: number,"loaded_at"?: string,"set_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"cron_runs": {
                  Row: {
                    "finished_at": string | null,"id": number,"ok": boolean | null,"started_at": string,"woken_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "finished_at"?: string | null,"id"?: never,"ok"?: boolean | null,"started_at"?: string,"woken_by": string
                  }
                  Update: {
                    "finished_at"?: string | null,"id"?: never,"ok"?: boolean | null,"started_at"?: string,"woken_by"?: string
                  }
                  Relationships: [
                    
                  ]
                },"cron_tickets": {
                  Row: {
                    "claimed_at": string | null,"hash": string,"made_at": string,"request_id": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "claimed_at"?: string | null,"hash": string,"made_at"?: string,"request_id"?: number | null
                  }
                  Update: {
                    "claimed_at"?: string | null,"hash"?: string,"made_at"?: string,"request_id"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"deliveries": {
                  Row: {
                    "address": string | null,"cancelled_at": string | null,"city": string | null,"cod_c": number,"cod_payment": string | null,"courier": string | null,"created_at": string,"created_by": string | null,"delivered_at": string | null,"driver_id": string | null,"fee_c": number,"id": string,"install": boolean,"mode": Database["public"]['Enums']["delivery_mode"],"note": string | null,"order_id": string,"out_at": string | null,"planned_on": string | null,"signature_path": string | null,"signed_by": string | null,"slot": string | null,"status": Database["public"]['Enums']["delivery_status"],"tracking": string | null,"tracking_url": string | null,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"cancelled_at"?: string | null,"city"?: string | null,"cod_c"?: number,"cod_payment"?: string | null,"courier"?: string | null,"created_at"?: string,"created_by"?: string | null,"delivered_at"?: string | null,"driver_id"?: string | null,"fee_c"?: number,"id"?: string,"install"?: boolean,"mode": Database["public"]['Enums']["delivery_mode"],"note"?: string | null,"order_id": string,"out_at"?: string | null,"planned_on"?: string | null,"signature_path"?: string | null,"signed_by"?: string | null,"slot"?: string | null,"status"?: Database["public"]['Enums']["delivery_status"],"tracking"?: string | null,"tracking_url"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "address"?: string | null,"cancelled_at"?: string | null,"city"?: string | null,"cod_c"?: number,"cod_payment"?: string | null,"courier"?: string | null,"created_at"?: string,"created_by"?: string | null,"delivered_at"?: string | null,"driver_id"?: string | null,"fee_c"?: number,"id"?: string,"install"?: boolean,"mode"?: Database["public"]['Enums']["delivery_mode"],"note"?: string | null,"order_id"?: string,"out_at"?: string | null,"planned_on"?: string | null,"signature_path"?: string | null,"signed_by"?: string | null,"slot"?: string | null,"status"?: Database["public"]['Enums']["delivery_status"],"tracking"?: string | null,"tracking_url"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "deliveries_cod_payment_fkey"
      columns: ["cod_payment"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_driver_id_fkey"
      columns: ["driver_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "production_board"
      referencedColumns: ["id"]
    }
                  ]
                },"delivery_items": {
                  Row: {
                    "delivery_id": string,"item_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "delivery_id": string,"item_id": string
                  }
                  Update: {
                    "delivery_id"?: string,"item_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "delivery_items_delivery_id_fkey"
      columns: ["delivery_id"]
isOneToOne: false
      referencedRelation: "deliveries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "delivery_items_delivery_id_fkey"
      columns: ["delivery_id"]
isOneToOne: false
      referencedRelation: "delivery_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "delivery_items_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    }
                  ]
                },"doc_counters": {
                  Row: {
                    "kind": string,"last": number,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "kind": string,"last": number,"year": number
                  }
                  Update: {
                    "kind"?: string,"last"?: number,"year"?: number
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
                },"invoice_counters": {
                  Row: {
                    "kind": Database["public"]['Enums']["invoice_kind"],"last": number,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "kind": Database["public"]['Enums']["invoice_kind"],"last": number,"year": number
                  }
                  Update: {
                    "kind"?: Database["public"]['Enums']["invoice_kind"],"last"?: number,"year"?: number
                  }
                  Relationships: [
                    
                  ]
                },"invoice_lines": {
                  Row: {
                    "detail": string | null,"discount_ht_c": number,"ht_c": number,"invoice_id": string,"label": string,"position": number,"qty": number,"ttc_c": number,"unit_ht_c": number,"vat_bp": number,"vat_c": number
                  }
                  ComputedFields: never
                  Insert: {
                    "detail"?: string | null,"discount_ht_c"?: number,"ht_c": number,"invoice_id": string,"label": string,"position": number,"qty": number,"ttc_c": number,"unit_ht_c": number,"vat_bp": number,"vat_c": number
                  }
                  Update: {
                    "detail"?: string | null,"discount_ht_c"?: number,"ht_c"?: number,"invoice_id"?: string,"label"?: string,"position"?: number,"qty"?: number,"ttc_c"?: number,"unit_ht_c"?: number,"vat_bp"?: number,"vat_c"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoice_lines_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    }
                  ]
                },"invoice_settings": {
                  Row: {
                    "address": string | null,"footer": string | null,"ice": string | null,"id": number,"if_number": string | null,"legal_form": string | null,"legal_name": string | null,"patente": string | null,"rc": string | null,"updated_at": string,"updated_by": string | null,"vat_bp": number,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"footer"?: string | null,"ice"?: string | null,"id"?: number,"if_number"?: string | null,"legal_form"?: string | null,"legal_name"?: string | null,"patente"?: string | null,"rc"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"vat_bp"?: number,"version"?: number
                  }
                  Update: {
                    "address"?: string | null,"footer"?: string | null,"ice"?: string | null,"id"?: number,"if_number"?: string | null,"legal_form"?: string | null,"legal_name"?: string | null,"patente"?: string | null,"rc"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"vat_bp"?: number,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"invoices": {
                  Row: {
                    "buyer": NonNullable<Json>,"created_at": string,"created_by": string | null,"credits": string | null,"ht_c": number,"id": string,"issued_on": string,"kind": Database["public"]['Enums']["invoice_kind"],"lang": string,"number": string,"order_id": string,"paid_c": number,"payment_id": string | null,"pdf_path": string | null,"reason": string | null,"seller": NonNullable<Json>,"ttc_c": number,"vat_c": number
                  }
                  ComputedFields: never
                  Insert: {
                    "buyer": NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"credits"?: string | null,"ht_c": number,"id"?: string,"issued_on": string,"kind": Database["public"]['Enums']["invoice_kind"],"lang": string,"number": string,"order_id": string,"paid_c"?: number,"payment_id"?: string | null,"pdf_path"?: string | null,"reason"?: string | null,"seller": NonNullable<Json>,"ttc_c": number,"vat_c": number
                  }
                  Update: {
                    "buyer"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"credits"?: string | null,"ht_c"?: number,"id"?: string,"issued_on"?: string,"kind"?: Database["public"]['Enums']["invoice_kind"],"lang"?: string,"number"?: string,"order_id"?: string,"paid_c"?: number,"payment_id"?: string | null,"pdf_path"?: string | null,"reason"?: string | null,"seller"?: NonNullable<Json>,"ttc_c"?: number,"vat_c"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_credits_fkey"
      columns: ["credits"]
isOneToOne: true
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "production_board"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"leads": {
                  Row: {
                    "analysis": Json | null,"created_at": string,"handled": boolean,"id": string,"kind": string,"message": string | null,"name": string | null,"phone": string | null,"updated_at": string,"updated_by": string | null,"upload": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "analysis"?: Json | null,"created_at"?: string,"handled"?: boolean,"id"?: string,"kind": string,"message"?: string | null,"name"?: string | null,"phone"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"upload"?: string | null,"version"?: number
                  }
                  Update: {
                    "analysis"?: Json | null,"created_at"?: string,"handled"?: boolean,"id"?: string,"kind"?: string,"message"?: string | null,"name"?: string | null,"phone"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"upload"?: string | null,"version"?: number
                  }
                  Relationships: [
                    
                  ]
},"journal_articles": {
                  Row: {
                    "body_en": string,"body_fr": string,"created_at": string,"created_by": string | null,"description_en": string,"description_fr": string,"id": string,"published_on": string,"room": string | null,"slug": string,"status": string,"title_en": string,"title_fr": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body_en"?: string,"body_fr": string,"created_at"?: string,"created_by"?: string | null,"description_en"?: string,"description_fr": string,"id"?: string,"published_on"?: string,"room"?: string | null,"slug": string,"status"?: string,"title_en"?: string,"title_fr": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "body_en"?: string,"body_fr"?: string,"created_at"?: string,"created_by"?: string | null,"description_en"?: string,"description_fr"?: string,"id"?: string,"published_on"?: string,"room"?: string | null,"slug"?: string,"status"?: string,"title_en"?: string,"title_fr"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    
                  ]
},"gallery_photos": {
                  Row: {
                    "caption_en": string | null,"caption_fr": string | null,"created_at": string,"created_by": string | null,"height": number,"id": string,"order_id": string,"path": string,"photo_id": string,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "caption_en"?: string | null,"caption_fr"?: string | null,"created_at"?: string,"created_by"?: string | null,"height": number,"id"?: string,"order_id": string,"path": string,"photo_id": string,"width": number
                  }
                  Update: {
                    "caption_en"?: string | null,"caption_fr"?: string | null,"created_at"?: string,"created_by"?: string | null,"height"?: number,"id"?: string,"order_id"?: string,"path"?: string,"photo_id"?: string,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "gallery_photos_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gallery_photos_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gallery_photos_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "production_board"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gallery_photos_photo_id_fkey"
      columns: ["photo_id"]
isOneToOne: true
      referencedRelation: "order_photos"
      referencedColumns: ["id"]
    }
                  ]
                },"materials": {
                  Row: {
                    "active": boolean,"cost_c": number,"created_at": string,"created_by": string | null,"demo": boolean,"id": string,"kind": Database["public"]['Enums']["material_kind"],"min_qty": number,"name": string,"note": string | null,"on_hand": number,"supplier_id": string | null,"unit": Database["public"]['Enums']["stock_unit"],"updated_at": string,"updated_by": string | null,"variant": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"cost_c"?: number,"created_at"?: string,"created_by"?: string | null,"demo"?: boolean,"id"?: string,"kind": Database["public"]['Enums']["material_kind"],"min_qty"?: number,"name": string,"note"?: string | null,"on_hand"?: number,"supplier_id"?: string | null,"unit": Database["public"]['Enums']["stock_unit"],"updated_at"?: string,"updated_by"?: string | null,"variant"?: string | null,"version"?: number
                  }
                  Update: {
                    "active"?: boolean,"cost_c"?: number,"created_at"?: string,"created_by"?: string | null,"demo"?: boolean,"id"?: string,"kind"?: Database["public"]['Enums']["material_kind"],"min_qty"?: number,"name"?: string,"note"?: string | null,"on_hand"?: number,"supplier_id"?: string | null,"unit"?: Database["public"]['Enums']["stock_unit"],"updated_at"?: string,"updated_by"?: string | null,"variant"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "materials_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "materials_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"notify_prefs": {
                  Row: {
                    "assistant_cost": boolean | null,"balance_due": boolean | null,"late_orders": boolean | null,"morning_brief": boolean | null,"new_request": boolean | null,"review_new": boolean | null,"unanswered": boolean | null,"updated_at": string,"user_id": string,"weekly_summary": boolean | null,"whatsapp_in": boolean | null
                  }
                  ComputedFields: never
                  Insert: {
                    "assistant_cost"?: boolean | null,"balance_due"?: boolean | null,"late_orders"?: boolean | null,"morning_brief"?: boolean | null,"new_request"?: boolean | null,"review_new"?: boolean | null,"unanswered"?: boolean | null,"updated_at"?: string,"user_id": string,"weekly_summary"?: boolean | null,"whatsapp_in"?: boolean | null
                  }
                  Update: {
                    "assistant_cost"?: boolean | null,"balance_due"?: boolean | null,"late_orders"?: boolean | null,"morning_brief"?: boolean | null,"new_request"?: boolean | null,"review_new"?: boolean | null,"unanswered"?: boolean | null,"updated_at"?: string,"user_id"?: string,"weekly_summary"?: boolean | null,"whatsapp_in"?: boolean | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notify_prefs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"order_events": {
                  Row: {
                    "actor": string | null,"at": string,"body": string | null,"id": number,"kind": Database["public"]['Enums']["order_event_kind"],"meta": Json | null,"order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor"?: string | null,"at"?: string,"body"?: string | null,"id"?: never,"kind": Database["public"]['Enums']["order_event_kind"],"meta"?: Json | null,"order_id": string
                  }
                  Update: {
                    "actor"?: string | null,"at"?: string,"body"?: string | null,"id"?: never,"kind"?: Database["public"]['Enums']["order_event_kind"],"meta"?: Json | null,"order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_events_actor_fkey"
      columns: ["actor"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "production_board"
      referencedColumns: ["id"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "design": Json | null,"detail": string | null,"discount_c": number,"id": string,"kind": Database["public"]['Enums']["line_kind"],"label": string,"order_id": string,"position": number,"qty": number,"unit_c": number
                  }
                  ComputedFields: never
                  Insert: {
                    "design"?: Json | null,"detail"?: string | null,"discount_c"?: number,"id"?: string,"kind": Database["public"]['Enums']["line_kind"],"label": string,"order_id": string,"position": number,"qty": number,"unit_c": number
                  }
                  Update: {
                    "design"?: Json | null,"detail"?: string | null,"discount_c"?: number,"id"?: string,"kind"?: Database["public"]['Enums']["line_kind"],"label"?: string,"order_id"?: string,"position"?: number,"qty"?: number,"unit_c"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "production_board"
      referencedColumns: ["id"]
    }
                  ]
                },"order_photos": {
                  Row: {
                    "created_at": string,"created_by": string | null,"delivery_id": string | null,"id": string,"item_id": string | null,"order_id": string,"path": string,"shown": boolean,"step": Database["public"]['Enums']["step_kind"] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"delivery_id"?: string | null,"id"?: string,"item_id"?: string | null,"order_id": string,"path": string,"shown"?: boolean,"step"?: Database["public"]['Enums']["step_kind"] | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"delivery_id"?: string | null,"id"?: string,"item_id"?: string | null,"order_id"?: string,"path"?: string,"shown"?: boolean,"step"?: Database["public"]['Enums']["step_kind"] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_photos_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_photos_delivery_id_fkey"
      columns: ["delivery_id"]
isOneToOne: false
      referencedRelation: "deliveries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_photos_delivery_id_fkey"
      columns: ["delivery_id"]
isOneToOne: false
      referencedRelation: "delivery_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_photos_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_photos_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_photos_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_photos_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "production_board"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "agreed_c": number,"cancel_reason": string | null,"cancelled_at": string | null,"client_id": string,"created_at": string,"created_by": string | null,"deposit_c": number,"deposit_outcome": string | null,"due_on": string | null,"gallery_ok": boolean | null,"gallery_ok_at": string | null,"gallery_ok_by": string | null,"id": string,"lead_time": string | null,"note": string | null,"number": string,"quote_id": string | null,"request_id": string | null,"shop_order_id": string | null,"status": Database["public"]['Enums']["order_status"],"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "agreed_c": number,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"client_id": string,"created_at"?: string,"created_by"?: string | null,"deposit_c": number,"deposit_outcome"?: string | null,"due_on"?: string | null,"gallery_ok"?: boolean | null,"gallery_ok_at"?: string | null,"gallery_ok_by"?: string | null,"id"?: string,"lead_time"?: string | null,"note"?: string | null,"number": string,"quote_id"?: string | null,"request_id"?: string | null,"shop_order_id"?: string | null,"status"?: Database["public"]['Enums']["order_status"],"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "agreed_c"?: number,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"client_id"?: string,"created_at"?: string,"created_by"?: string | null,"deposit_c"?: number,"deposit_outcome"?: string | null,"due_on"?: string | null,"gallery_ok"?: boolean | null,"gallery_ok_at"?: string | null,"gallery_ok_by"?: string | null,"id"?: string,"lead_time"?: string | null,"note"?: string | null,"number"?: string,"quote_id"?: string | null,"request_id"?: string | null,"shop_order_id"?: string | null,"status"?: Database["public"]['Enums']["order_status"],"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_shop_order_id_fkey"
      columns: ["shop_order_id"]
isOneToOne: true
      referencedRelation: "shop_orders"
      referencedColumns: ["id"]
    },                    {
      foreignKeyName: "orders_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["client_id"]
    },{
      foreignKeyName: "orders_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "quote_list"
      referencedColumns: ["client_id"]
    },{
      foreignKeyName: "orders_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "request_list"
      referencedColumns: ["client_id"]
    },{
      foreignKeyName: "orders_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_quote_id_fkey"
      columns: ["quote_id"]
isOneToOne: true
      referencedRelation: "quote_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_quote_id_fkey"
      columns: ["quote_id"]
isOneToOne: true
      referencedRelation: "quotes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "request_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_links": {
                  Row: {
                    "amount_c": number,"cancelled_at": string | null,"created_at": string,"created_by": string | null,"expires_at": string,"id": string,"kind": Database["public"]['Enums']["pay_kind"],"oid": string,"order_id": string,"paid_at": string | null,"payment_id": string | null,"status": Database["public"]['Enums']["link_status"],"token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_c": number,"cancelled_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"expires_at": string,"id"?: string,"kind": Database["public"]['Enums']["pay_kind"],"oid": string,"order_id": string,"paid_at"?: string | null,"payment_id"?: string | null,"status"?: Database["public"]['Enums']["link_status"],"token": string
                  }
                  Update: {
                    "amount_c"?: number,"cancelled_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["pay_kind"],"oid"?: string,"order_id"?: string,"paid_at"?: string | null,"payment_id"?: string | null,"status"?: Database["public"]['Enums']["link_status"],"token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_links_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_links_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_links_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_links_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "production_board"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_links_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: true
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_c": number,"created_at": string,"created_by": string | null,"external_id": string | null,"id": string,"kind": Database["public"]['Enums']["pay_kind"],"method": Database["public"]['Enums']["pay_method"],"note": string | null,"order_id": string | null,"passed_on": string | null,"received_on": string,"shop_order_id": string | null,"state": Database["public"]['Enums']["pay_state"],"void_reason": string | null,"voided_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_c": number,"created_at"?: string,"created_by"?: string | null,"external_id"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["pay_kind"],"method": Database["public"]['Enums']["pay_method"],"note"?: string | null,"order_id"?: string | null,"passed_on"?: string | null,"received_on": string,"shop_order_id"?: string | null,"state"?: Database["public"]['Enums']["pay_state"],"void_reason"?: string | null,"voided_at"?: string | null
                  }
                  Update: {
                    "amount_c"?: number,"created_at"?: string,"created_by"?: string | null,"external_id"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["pay_kind"],"method"?: Database["public"]['Enums']["pay_method"],"note"?: string | null,"order_id"?: string | null,"passed_on"?: string | null,"received_on"?: string,"shop_order_id"?: string | null,"state"?: Database["public"]['Enums']["pay_state"],"void_reason"?: string | null,"voided_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "production_board"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_shop_order_id_fkey"
      columns: ["shop_order_id"]
isOneToOne: false
      referencedRelation: "shop_orders"
      referencedColumns: ["id"]
    }
                  ]
                },"production_steps": {
                  Row: {
                    "done_at": string | null,"done_by": string | null,"id": string,"item_id": string,"order_id": string,"step": Database["public"]['Enums']["step_kind"]
                  }
                  ComputedFields: never
                  Insert: {
                    "done_at"?: string | null,"done_by"?: string | null,"id"?: string,"item_id": string,"order_id": string,"step": Database["public"]['Enums']["step_kind"]
                  }
                  Update: {
                    "done_at"?: string | null,"done_by"?: string | null,"id"?: string,"item_id"?: string,"order_id"?: string,"step"?: Database["public"]['Enums']["step_kind"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "production_steps_done_by_fkey"
      columns: ["done_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "production_steps_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "production_steps_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "production_steps_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "production_steps_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "production_board"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "active": boolean,"category": string,"created_at": string,"data": NonNullable<Json>,"featured": boolean,"id": string,"position": number,"slug": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"category": string,"created_at"?: string,"data": NonNullable<Json>,"featured"?: boolean,"id"?: string,"position"?: number,"slug": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "active"?: boolean,"category"?: string,"created_at"?: string,"data"?: NonNullable<Json>,"featured"?: boolean,"id"?: string,"position"?: number,"slug"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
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
                },"promotion_limits": {
                  Row: {
                    "id": number,"max_amount": number,"max_percent": number,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: number,"max_amount"?: number,"max_percent"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "id"?: number,"max_amount"?: number,"max_percent"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [

                  ]
                },"promotions": {
                  Row: {
                    "active": boolean,"banner": Json,"categories": string[],"code": string | null,"created_at": string,"ends_at": string | null,"id": string,"kind": string,"name": string,"products": string[],"scope": string,"starts_at": string,"updated_at": string,"updated_by": string | null,"value": number,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"banner"?: Json,"categories"?: string[],"code"?: string | null,"created_at"?: string,"ends_at"?: string | null,"id"?: string,"kind": string,"name": string,"products"?: string[],"scope": string,"starts_at"?: string,"updated_at"?: string,"updated_by"?: string | null,"value": number,"version"?: number
                  }
                  Update: {
                    "active"?: boolean,"banner"?: Json,"categories"?: string[],"code"?: string | null,"created_at"?: string,"ends_at"?: string | null,"id"?: string,"kind"?: string,"name"?: string,"products"?: string[],"scope"?: string,"starts_at"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: number,"version"?: number
                  }
                  Relationships: [

                  ]
                },"purchase_lines": {
                  Row: {
                    "id": string,"material_id": string,"position": number,"purchase_id": string,"qty": number,"received_qty": number,"unit_cost_c": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"material_id": string,"position"?: number,"purchase_id": string,"qty": number,"received_qty"?: number,"unit_cost_c"?: number | null
                  }
                  Update: {
                    "id"?: string,"material_id"?: string,"position"?: number,"purchase_id"?: string,"qty"?: number,"received_qty"?: number,"unit_cost_c"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchase_lines_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "material_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_lines_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_lines_purchase_id_fkey"
      columns: ["purchase_id"]
isOneToOne: false
      referencedRelation: "purchase_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_lines_purchase_id_fkey"
      columns: ["purchase_id"]
isOneToOne: false
      referencedRelation: "purchase_orders"
      referencedColumns: ["id"]
    }
                  ]
                },"purchase_orders": {
                  Row: {
                    "created_at": string,"created_by": string | null,"expected_on": string | null,"id": string,"note": string | null,"number": string,"received_at": string | null,"sent_at": string | null,"status": Database["public"]['Enums']["purchase_status"],"supplier_id": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"expected_on"?: string | null,"id"?: string,"note"?: string | null,"number": string,"received_at"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["purchase_status"],"supplier_id": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"expected_on"?: string | null,"id"?: string,"note"?: string | null,"number"?: string,"received_at"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["purchase_status"],"supplier_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchase_orders_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_orders_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"fails": number,"id": string,"label": string,"last_ok_at": string | null,"p256dh": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"fails"?: number,"id"?: string,"label"?: string,"last_ok_at"?: string | null,"p256dh": string,"user_id": string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"fails"?: number,"id"?: string,"label"?: string,"last_ok_at"?: string | null,"p256dh"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"quote_lines": {
                  Row: {
                    "design": Json | null,"detail": string | null,"discount_c": number,"id": string,"kind": Database["public"]['Enums']["line_kind"],"label": string,"position": number,"qty": number,"quote_id": string,"unit_c": number
                  }
                  ComputedFields: never
                  Insert: {
                    "design"?: Json | null,"detail"?: string | null,"discount_c"?: number,"id"?: string,"kind"?: Database["public"]['Enums']["line_kind"],"label": string,"position": number,"qty"?: number,"quote_id": string,"unit_c": number
                  }
                  Update: {
                    "design"?: Json | null,"detail"?: string | null,"discount_c"?: number,"id"?: string,"kind"?: Database["public"]['Enums']["line_kind"],"label"?: string,"position"?: number,"qty"?: number,"quote_id"?: string,"unit_c"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quote_lines_quote_id_fkey"
      columns: ["quote_id"]
isOneToOne: false
      referencedRelation: "quote_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quote_lines_quote_id_fkey"
      columns: ["quote_id"]
isOneToOne: false
      referencedRelation: "quotes"
      referencedColumns: ["id"]
    }
                  ]
                },"quotes": {
                  Row: {
                    "client_id": string,"created_at": string,"created_by": string | null,"decided_at": string | null,"decline_reason": string | null,"deposit_pct": number,"id": string,"lang": string,"lead_time": string | null,"note": string | null,"number": string,"replaces": string | null,"request_id": string | null,"sent_at": string | null,"sent_by": string | null,"status": Database["public"]['Enums']["quote_status"],"total_c": number,"updated_at": string,"updated_by": string | null,"valid_until": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decline_reason"?: string | null,"deposit_pct"?: number,"id"?: string,"lang"?: string,"lead_time"?: string | null,"note"?: string | null,"number": string,"replaces"?: string | null,"request_id"?: string | null,"sent_at"?: string | null,"sent_by"?: string | null,"status"?: Database["public"]['Enums']["quote_status"],"total_c"?: number,"updated_at"?: string,"updated_by"?: string | null,"valid_until"?: string | null,"version"?: number
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decline_reason"?: string | null,"deposit_pct"?: number,"id"?: string,"lang"?: string,"lead_time"?: string | null,"note"?: string | null,"number"?: string,"replaces"?: string | null,"request_id"?: string | null,"sent_at"?: string | null,"sent_by"?: string | null,"status"?: Database["public"]['Enums']["quote_status"],"total_c"?: number,"updated_at"?: string,"updated_by"?: string | null,"valid_until"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quotes_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotes_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["client_id"]
    },{
      foreignKeyName: "quotes_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "quote_list"
      referencedColumns: ["client_id"]
    },{
      foreignKeyName: "quotes_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "request_list"
      referencedColumns: ["client_id"]
    },{
      foreignKeyName: "quotes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotes_replaces_fkey"
      columns: ["replaces"]
isOneToOne: false
      referencedRelation: "quote_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotes_replaces_fkey"
      columns: ["replaces"]
isOneToOne: false
      referencedRelation: "quotes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotes_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "request_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotes_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    }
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
                },"request_files": {
                  Row: {
                    "checks": Json | null,"created_at": string,"id": string,"kind": string,"mime": string,"name": string,"path": string,"request_id": string,"size": number
                  }
                  ComputedFields: never
                  Insert: {
                    "checks"?: Json | null,"created_at"?: string,"id"?: string,"kind": string,"mime": string,"name": string,"path": string,"request_id": string,"size": number
                  }
                  Update: {
                    "checks"?: Json | null,"created_at"?: string,"id"?: string,"kind"?: string,"mime"?: string,"name"?: string,"path"?: string,"request_id"?: string,"size"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "request_files_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    }
                  ]
                },"requests": {
                  Row: {
                    "assigned_to": string | null,"city": string | null,"client_id": string,"created_at": string,"brief": Json | null,"design": Json | null,"design_id": string | null,"design_version": number | null,"duplicate_of": string | null,"first_reply_at": string | null,"id": string,"lang": string,"message": string | null,"number": string,"reply_by": string | null,"source": Database["public"]['Enums']["request_source"],"status": Database["public"]['Enums']["request_status"],"topic": string | null,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"city"?: string | null,"client_id": string,"created_at"?: string,"brief"?: Json | null,"design"?: Json | null,"design_id"?: string | null,"design_version"?: number | null,"duplicate_of"?: string | null,"first_reply_at"?: string | null,"id"?: string,"lang"?: string,"message"?: string | null,"number": string,"reply_by"?: string | null,"source": Database["public"]['Enums']["request_source"],"status"?: Database["public"]['Enums']["request_status"],"topic"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "assigned_to"?: string | null,"city"?: string | null,"client_id"?: string,"created_at"?: string,"brief"?: Json | null,"design"?: Json | null,"design_id"?: string | null,"design_version"?: number | null,"duplicate_of"?: string | null,"first_reply_at"?: string | null,"id"?: string,"lang"?: string,"message"?: string | null,"number"?: string,"reply_by"?: string | null,"source"?: Database["public"]['Enums']["request_source"],"status"?: Database["public"]['Enums']["request_status"],"topic"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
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
      referencedRelation: "order_list"
      referencedColumns: ["client_id"]
    },{
      foreignKeyName: "requests_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "quote_list"
      referencedColumns: ["client_id"]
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
                },"reservations": {
                  Row: {
                    "by_hand": boolean,"cost_c": number | null,"created_at": string,"created_by": string | null,"id": string,"item_id": string | null,"material_id": string,"order_id": string,"qty": number,"state": Database["public"]['Enums']["reservation_state"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "by_hand"?: boolean,"cost_c"?: number | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"item_id"?: string | null,"material_id": string,"order_id": string,"qty": number,"state"?: Database["public"]['Enums']["reservation_state"],"updated_at"?: string
                  }
                  Update: {
                    "by_hand"?: boolean,"cost_c"?: number | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"item_id"?: string | null,"material_id"?: string,"order_id"?: string,"qty"?: number,"state"?: Database["public"]['Enums']["reservation_state"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reservations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservations_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservations_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "material_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservations_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservations_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservations_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservations_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "production_board"
      referencedColumns: ["id"]
    }
                  ]
                },"reviews": {
                  Row: {
                    "author": string,"city": string | null,"client_id": string,"client_text": string | null,"created_at": string,"decided_at": string | null,"id": string,"lang": string,"order_id": string,"photo": string | null,"photo_h": number | null,"photo_public": string | null,"photo_w": number | null,"publish": boolean,"replied_at": string | null,"reply": string | null,"stars": number,"status": string,"text": string | null,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "author": string,"city"?: string | null,"client_id": string,"client_text"?: string | null,"photo"?: string | null,"photo_h"?: number | null,"photo_public"?: string | null,"photo_w"?: number | null,"created_at"?: string,"decided_at"?: string | null,"id"?: string,"lang": string,"order_id": string,"publish"?: boolean,"replied_at"?: string | null,"reply"?: string | null,"stars": number,"status"?: string,"text"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "author"?: string,"city"?: string | null,"client_id"?: string,"client_text"?: string | null,"photo"?: string | null,"photo_h"?: number | null,"photo_public"?: string | null,"photo_w"?: number | null,"created_at"?: string,"decided_at"?: string | null,"id"?: string,"lang"?: string,"order_id"?: string,"publish"?: boolean,"replied_at"?: string | null,"reply"?: string | null,"stars"?: number,"status"?: string,"text"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["client_id"]
    },{
      foreignKeyName: "reviews_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "quote_list"
      referencedColumns: ["client_id"]
    },{
      foreignKeyName: "reviews_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "request_list"
      referencedColumns: ["client_id"]
    },{
      foreignKeyName: "reviews_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "order_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "production_board"
      referencedColumns: ["id"]
    }
                  ]
                },"role_caps": {
                  Row: {
                    "cap": string,"mfa": boolean,"role": Database["public"]['Enums']["app_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "cap": string,"mfa": boolean,"role": Database["public"]['Enums']["app_role"]
                  }
                  Update: {
                    "cap"?: string,"mfa"?: boolean,"role"?: Database["public"]['Enums']["app_role"]
                  }
                  Relationships: [
                    
                  ]
                },"shop_orders": {
                  Row: {
                    "address": string | null,"city": string,"created_at": string,"customer_name": string,"delivery_c": number,"deposit_c": number,"email": string | null,"has_estimate": boolean,"id": string,"idempotency_key": string | null,"lang": string,"lines": NonNullable<Json>,"note": string | null,"paid_c": number,"payment_method": string,"payment_status": Database["public"]['Enums']["shop_payment_status"],"phone": string,"ref": string,"source": string | null,"staff_note": string | null,"status": Database["public"]['Enums']["shop_order_status"],"subtotal_c": number,"total_c": number,"updated_at": string,"updated_by": string | null,"version": number,"zone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"city": string,"created_at"?: string,"customer_name": string,"delivery_c": number,"deposit_c"?: number,"email"?: string | null,"has_estimate"?: boolean,"id"?: string,"idempotency_key"?: string | null,"lang"?: string,"lines": NonNullable<Json>,"note"?: string | null,"paid_c"?: number,"payment_method": string,"payment_status"?: Database["public"]['Enums']["shop_payment_status"],"phone": string,"ref": string,"source"?: string | null,"staff_note"?: string | null,"status"?: Database["public"]['Enums']["shop_order_status"],"subtotal_c": number,"total_c": number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"zone": string
                  }
                  Update: {
                    "address"?: string | null,"city"?: string,"created_at"?: string,"customer_name"?: string,"delivery_c"?: number,"deposit_c"?: number,"email"?: string | null,"has_estimate"?: boolean,"id"?: string,"idempotency_key"?: string | null,"lang"?: string,"lines"?: NonNullable<Json>,"note"?: string | null,"paid_c"?: number,"payment_method"?: string,"payment_status"?: Database["public"]['Enums']["shop_payment_status"],"phone"?: string,"ref"?: string,"source"?: string | null,"staff_note"?: string | null,"status"?: Database["public"]['Enums']["shop_order_status"],"subtotal_c"?: number,"total_c"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"zone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"shop_reviews": {
                  Row: {
                    "author": string,"body": string,"city": string | null,"created_at": string,"id": string,"photo": string | null,"product_slug": string | null,"published": boolean,"rating": number,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "author": string,"body": string,"city"?: string | null,"created_at"?: string,"id"?: string,"photo"?: string | null,"product_slug"?: string | null,"published"?: boolean,"rating": number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "author"?: string,"body"?: string,"city"?: string | null,"created_at"?: string,"id"?: string,"photo"?: string | null,"product_slug"?: string | null,"published"?: boolean,"rating"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"shop_rate_sets": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"note": string | null,"rates": NonNullable<Json>,"restored_from": string | null,"shop_version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"rates": NonNullable<Json>,"restored_from"?: string | null,"shop_version": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"rates"?: NonNullable<Json>,"restored_from"?: string | null,"shop_version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "shop_rate_sets_restored_from_fkey"
      columns: ["restored_from"]
isOneToOne: false
      referencedRelation: "shop_rate_sets"
      referencedColumns: ["id"]
    }
                  ]
                },"shop_receipts": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decided_by": string | null,"expected_c": number,"id": string,"mime": string,"path": string,"payment_id": string | null,"reason": string | null,"shop_order_id": string,"size": number,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"expected_c": number,"id"?: string,"mime": string,"path": string,"payment_id"?: string | null,"reason"?: string | null,"shop_order_id": string,"size": number,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"expected_c"?: number,"id"?: string,"mime"?: string,"path"?: string,"payment_id"?: string | null,"reason"?: string | null,"shop_order_id"?: string,"size"?: number,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shop_receipts_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shop_receipts_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shop_receipts_shop_order_id_fkey"
      columns: ["shop_order_id"]
isOneToOne: false
      referencedRelation: "shop_orders"
      referencedColumns: ["id"]
    }
                  ]
                },"shop_settings": {
                  Row: {
                    "data": NonNullable<Json>,"id": number,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "data"?: NonNullable<Json>,"id"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "data"?: NonNullable<Json>,"id"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"stock_moves": {
                  Row: {
                    "cost_c": number | null,"created_at": string,"created_by": string | null,"id": string,"kind": Database["public"]['Enums']["move_kind"],"material_id": string,"order_id": string | null,"qty": number,"reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_c"?: number | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["move_kind"],"material_id": string,"order_id"?: string | null,"qty": number,"reason"?: string | null
                  }
                  Update: {
                    "cost_c"?: number | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["move_kind"],"material_id"?: string,"order_id"?: string | null,"qty"?: number,"reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_moves_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_moves_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "material_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_moves_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_moves_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_moves_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_moves_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "production_board"
      referencedColumns: ["id"]
    }
                  ]
                },"suppliers": {
                  Row: {
                    "active": boolean,"created_at": string,"created_by": string | null,"demo": boolean,"email": string | null,"id": string,"lead_days": number | null,"name": string,"note": string | null,"phone": string | null,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"created_by"?: string | null,"demo"?: boolean,"email"?: string | null,"id"?: string,"lead_days"?: number | null,"name": string,"note"?: string | null,"phone"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"created_by"?: string | null,"demo"?: boolean,"email"?: string | null,"id"?: string,"lead_days"?: number | null,"name"?: string,"note"?: string | null,"phone"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "suppliers_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"whatsapp_contacts": {
                  Row: {
                    "created_at": string,"last_in_at": string | null,"last_out_at": string | null,"name": string | null,"phone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"last_in_at"?: string | null,"last_out_at"?: string | null,"name"?: string | null,"phone": string
                  }
                  Update: {
                    "created_at"?: string,"last_in_at"?: string | null,"last_out_at"?: string | null,"name"?: string | null,"phone"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "appointment_list": {
                  Row: {
                    "address": string | null,"city": string | null,"client_city": string | null,"client_id": string,"client_name": string,"client_phone": string | null,"created_at": string,"done_at": string | null,"id": string,"kind": Database["public"]['Enums']["appointment_kind"],"measures": Json | null,"minutes": number,"note": string | null,"photos_n": number | null,"report": string | null,"request_id": string | null,"request_number": string | null,"staff_id": string | null,"starts_at": string,"status": Database["public"]['Enums']["appointment_status"],"version": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "appointments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["client_id"]
    },{
      foreignKeyName: "appointments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "quote_list"
      referencedColumns: ["client_id"]
    },{
      foreignKeyName: "appointments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "request_list"
      referencedColumns: ["client_id"]
    },{
      foreignKeyName: "appointments_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "request_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"delivery_list": {
                  Row: {
                    "address": string | null,"city": string | null,"client_city": string | null,"client_name": string,"client_phone": string | null,"cod_c": number,"courier": string | null,"created_at": string,"delivered_at": string | null,"driver_id": string | null,"due_on": string | null,"fee_c": number,"id": string,"install": boolean,"items_n": number | null,"mode": Database["public"]['Enums']["delivery_mode"],"number": string,"order_id": string,"order_status": Database["public"]['Enums']["order_status"],"out_at": string | null,"planned_on": string | null,"slot": string | null,"status": Database["public"]['Enums']["delivery_status"],"tracking": string | null,"tracking_url": string | null,"version": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "deliveries_driver_id_fkey"
      columns: ["driver_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "production_board"
      referencedColumns: ["id"]
    }
                  ]
                },"material_list": {
                  Row: {
                    "active": boolean,"available": number | null,"id": string,"kind": Database["public"]['Enums']["material_kind"],"lead_days": number | null,"low": boolean | null,"min_qty": number,"name": string,"note": string | null,"on_hand": number,"reserved": number | null,"supplier_id": string | null,"supplier_name": string | null,"supplier_phone": string | null,"unit": Database["public"]['Enums']["stock_unit"],"updated_at": string,"variant": string | null,"version": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "materials_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"move_list": {
                  Row: {
                    "by_name": string | null,"created_at": string,"created_by": string | null,"id": string,"kind": Database["public"]['Enums']["move_kind"],"material_id": string,"number": string | null,"qty": number,"reason": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "stock_moves_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_moves_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "material_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_moves_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    }
                  ]
                },"order_list": {
                  Row: {
                    "agreed_c": number,"client_email": string | null,"client_id": string,"client_name": string,"client_phone": string | null,"created_at": string,"deposit_c": number,"due_on": string | null,"held_c": number | null,"id": string,"left_c": number | null,"number": string,"paid_c": number | null,"request_id": string | null,"status": Database["public"]['Enums']["order_status"]
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "orders_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "request_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    }
                  ]
                },"production_board": {
                  Row: {
                    "client_name": string,"created_at": string,"done_n": number | null,"due_on": string | null,"id": string,"items_n": number | null,"number": string,"status": Database["public"]['Enums']["order_status"],"steps_n": number | null,"version": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"purchase_line_list": {
                  Row: {
                    "id": string,"kind": Database["public"]['Enums']["material_kind"],"material_id": string,"material_name": string,"position": number,"purchase_id": string,"qty": number,"received_qty": number,"unit": Database["public"]['Enums']["stock_unit"],"variant": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "purchase_lines_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "material_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_lines_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_lines_purchase_id_fkey"
      columns: ["purchase_id"]
isOneToOne: false
      referencedRelation: "purchase_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_lines_purchase_id_fkey"
      columns: ["purchase_id"]
isOneToOne: false
      referencedRelation: "purchase_orders"
      referencedColumns: ["id"]
    }
                  ]
                },"purchase_list": {
                  Row: {
                    "created_at": string,"expected_on": string | null,"id": string,"lead_days": number | null,"lines": number | null,"note": string | null,"number": string,"received_at": string | null,"sent_at": string | null,"status": Database["public"]['Enums']["purchase_status"],"supplier_email": string | null,"supplier_id": string,"supplier_name": string,"supplier_phone": string | null,"version": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "purchase_orders_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"quote_list": {
                  Row: {
                    "client_email": string | null,"client_id": string,"client_name": string,"client_phone": string | null,"created_at": string,"id": string,"number": string,"request_id": string | null,"sent_at": string | null,"status": Database["public"]['Enums']["quote_status"],"total_c": number,"valid_until": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "quotes_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "request_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotes_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    }
                  ]
                },"request_list": {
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
                },"reservation_list": {
                  Row: {
                    "by_hand": boolean,"created_at": string,"id": string,"item_id": string | null,"item_label": string | null,"kind": Database["public"]['Enums']["material_kind"],"material_id": string,"material_name": string,"number": string,"order_id": string,"qty": number,"state": Database["public"]['Enums']["reservation_state"],"unit": Database["public"]['Enums']["stock_unit"],"variant": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "reservations_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservations_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "material_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservations_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservations_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "order_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservations_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservations_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "production_board"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "add_shop_receipt":
{ Args: { "p_mime": string,"p_path": string,"p_ref": string,"p_size": number }; Returns: string
                           },
"confirm_shop_receipt":
{ Args: { "p_amount_c": number,"p_id": string,"p_on": string }; Returns: string
                           },
"refuse_shop_receipt":
{ Args: { "p_id": string,"p_reason": string }; Returns: undefined
                           },
"accept_quote":
{ Args: { "p_id": string,"p_version": number }; Returns: string
                           },
"accept_quote_core":
{ Args: { "p_by": string,"p_id": string }; Returns: string
                           },
"add_appointment_photo":
{ Args: { "p_appointment": string,"p_path": string }; Returns: string
                           },
"add_case_photo":
{ Args: { "p_case": string,"p_path": string }; Returns: undefined
                           },
"add_delivery_photo":
{ Args: { "p_delivery": string,"p_path": string }; Returns: string
                           },
"add_order_photo":
{ Args: { "p_item": string,"p_order": string,"p_path": string,"p_step": Database["public"]['Enums']["step_kind"] }; Returns: string
                           },
"admin_search":
{ Args: { "lim"?: number,"q": string }; Returns: {
              "href": string,"id": string,"kind": string,"ref": string,"status": string,"subtitle": string,"title": string
            }[]
                           },
"apply_move":
{ Args: { "p_cost": number,"p_kind": Database["public"]['Enums']["move_kind"],"p_material": string,"p_order": string,"p_qty": number,"p_reason": string }; Returns: undefined
                           },
"appointment_step":
{ Args: { "p": Json,"p_id": string,"p_to": Database["public"]['Enums']["appointment_status"],"p_version": number }; Returns: Json
                           },
"assistant_append":
{ Args: { "p_after": number,"p_conversation": string,"p_messages": Json,"p_person": string }; Returns: number
                           },
"assistant_cap_reached":
{ Args: { "p_company_cap": number,"p_max_cost": number,"p_person": string,"p_person_cap": number }; Returns: string
                           },
"assistant_figures":
{ Args: { "p_now"?: string }; Returns: Json
                           },
"assistant_hold":
{ Args: { "p_company_cap": number,"p_conversation": string,"p_max_cost": number,"p_model": string,"p_person": string,"p_person_cap": number }; Returns: Json
                           },
"assistant_settle":
{ Args: { "p_cache_read": number,"p_cache_write": number,"p_cost": number,"p_id": string,"p_input": number,"p_latency_ms": number,"p_output": number,"p_stop_reason": string,"p_tools": (string)[] }; Returns: boolean
                           },
"assistant_start":
{ Args: { "p_company_cap": number,"p_max_cost": number,"p_model": string,"p_person": string,"p_person_cap": number,"p_prompt_version": string,"p_title": string }; Returns: Json
                           },
"auth_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["app_role"]
                           },
"automation_claim":
{ Args: { "p_key": string,"p_subjects": (string)[] }; Returns: (string)[]
                           },
"automation_done":
{ Args: { "p_detail"?: Json,"p_key": string,"p_ok": boolean,"p_subjects": (string)[] }; Returns: undefined
                           },
"automation_due":
{ Args: { "p_now"?: string }; Returns: Json
                           },
"automation_due_9b":
{ Args: { "p_now"?: string }; Returns: Json
                           },
"automation_due_9c":
{ Args: { "p_now"?: string }; Returns: Json
                           },
"automation_due_core":
{ Args: { "p_now"?: string }; Returns: Json
                           },
"can":
{ Args: { "p_cap": string }; Returns: boolean
                           },
"cancel_invoice":
{ Args: { "p_invoice": string,"p_reason": string }; Returns: string
                           },
"client_reminders":
{ Args: { "p_now": string }; Returns: Json
                           },
"cron_claim":
{ Args: { "p_ticket": string }; Returns: boolean
                           },
"cron_run_end":
{ Args: { "p_id": number,"p_ok": boolean }; Returns: undefined
                           },
"cron_run_start":
{ Args: { "p_by": string }; Returns: number
                           },
"cron_start":
{ Args: { "p_url": string }; Returns: number
                           },
"cron_stop":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"cron_wake":
{ Args: { "p_url": string }; Returns: number
                           },
"ht_of":
{ Args: { "p_bp": number,"p_ttc": number }; Returns: number
                           },
"invoice_seller":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"invoicing_ready":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"issue_invoice":
{ Args: { "p_buyer": Json,"p_order": string,"p_payment": string }; Returns: string
                           },
"next_invoice_number":
{ Args: { "p_kind": Database["public"]['Enums']["invoice_kind"],"p_on": string }; Returns: string
                           },
"orphan_files":
{ Args: { "p_bucket": string,"p_limit"?: number,"p_older"?: unknown }; Returns: string[]
                           },
"promotion_results":
{ Args: never; Returns: { "discount_c": number,"orders": number,"pieces": number,"promotion_id": string,"sales_c": number }[]
                           },
"publish_shop_rates":
{ Args: { "p_expected_version": number,"p_note"?: string,"p_rates": Json,"p_restored_from"?: string }; Returns: number
                           },
"reminder_sent_by_hand":
{ Args: { "p_key": string,"p_subject": string }; Returns: boolean
                           },
"reminders_todo":
{ Args: never; Returns: Json
                           },
"cancel_order":
{ Args: { "p_order": string,"p_outcome": string,"p_reason": string,"p_version": number }; Returns: undefined
                           },
"cancel_payment_link":
{ Args: { "p_link": string }; Returns: undefined
                           },
"cancel_purchase":
{ Args: { "p_id": string,"p_version": number }; Returns: undefined
                           },
"change_price":
{ Args: { "p_amount": number,"p_order": string,"p_reason": string,"p_version": number }; Returns: undefined
                           },
"check_can":
{ Args: { "p_cap": string }; Returns: undefined
                           },
"check_team":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"clean_measures":
{ Args: { "p": Json }; Returns: Json
                           },
"client_accept":
{ Args: { "p_quote": string,"p_token": string }; Returns: string
                           },
"client_link_for":
{ Args: { "p_order": string,"p_quote": string }; Returns: {
              "expires_at": string,"id": string,"token": string
            }[]
                           },
"client_pay":
{ Args: { "p_token": string }; Returns: string
                           },
"client_review":
{ Args: { "p_publish": boolean,"p_stars": number,"p_text": string,"p_token": string }; Returns: string
                           },
"client_view":
{ Args: { "p_token": string }; Returns: Json
                           },
"client_view_core":
{ Args: { "p_token": string }; Returns: Json
                           },
"convert_shop_order":
{ Args: { "p_phone": string,"p_ref": string,"p_version": number }; Returns: string
                           },
"count_stock":
{ Args: { "p_counts": Json,"p_reason": string }; Returns: Json
                           },
"courier_paid":
{ Args: { "p_on": string,"p_payment": string }; Returns: undefined
                           },
"create_payment_link":
{ Args: { "p_amount": number,"p_days"?: number,"p_kind": Database["public"]['Enums']["pay_kind"],"p_order": string }; Returns: string
                           },
"create_payment_link_core":
{ Args: { "p_amount": number,"p_by": string,"p_days": number,"p_kind": Database["public"]['Enums']["pay_kind"],"p_order": string }; Returns: string
                           },
"create_quote":
{ Args: { "p_client": string,"p_lines": Json,"p_request": string }; Returns: string
                           },
"dashboard":
{ Args: { "p_from": string,"p_to": string }; Returns: Json
                           },
"decline_quote":
{ Args: { "p_id": string,"p_reason": string }; Returns: undefined
                           },
"delivery_step":
{ Args: { "p_id": string,"p_signature"?: string,"p_signed_by"?: string,"p_to": Database["public"]['Enums']["delivery_status"] }; Returns: Json
                           },
"open_design":
{ Args: { "p_token": string }; Returns: Json
                           },
"save_design":
{ Args: { "p_contact"?: string,"p_doc": Json,"p_ip_hash"?: string }; Returns: string
                           },
"update_design":
{ Args: { "p_doc": Json,"p_ip_hash"?: string,"p_token": string }; Returns: boolean
                           },
"demo_purge_rows":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"demo_state":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"end_expired_demo":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"drop_reservation":
{ Args: { "p_id": string }; Returns: undefined
                           },
"extend_client_link":
{ Args: { "p_days": number,"p_link": string }; Returns: string
                           },
"is_manager":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_team":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"lead_rate":
{ Args: { "p_device"?: string,"p_ip_hash"?: string }; Returns: undefined
                           },
"items_free":
{ Args: { "p_order": string,"p_skip": string }; Returns: (string)[]
                           },
"link_of_quote":
{ Args: { "p_quote": string }; Returns: {
              "created_at": string,
"expires_at": string | null,
"id": string,
"quote_id": string | null,
"request_id": string | null,
"token": string,
"updated_at": string,
"updated_by": string | null,
"version": number
            }
                          SetofOptions: {
        from: "*"
        to: "client_links"
        isOneToOne: true
        isSetofReturn: false
      } },
"link_order":
{ Args: { "p_link": string }; Returns: {
              "agreed_c": number,
"cancel_reason": string | null,
"cancelled_at": string | null,
"client_id": string,
"created_at": string,
"created_by": string | null,
"deposit_c": number,
"deposit_outcome": string | null,
"due_on": string | null,
"id": string,
"lead_time": string | null,
"note": string | null,
"number": string,
"quote_id": string | null,
"request_id": string | null,
"status": Database["public"]['Enums']["order_status"],
"updated_at": string,
"updated_by": string | null,
"version": number
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"link_quotes":
{ Args: { "p_link": string }; Returns: string[]
                           },
"log_visit":
{ Args: { "a": Omit<Database["public"]['Tables']["appointments"]['Row'], Database["public"]['Tables']["appointments"]['ComputedFields']>,"p_action": string }; Returns: undefined
                           },
"mark_demo":
{ Args: { "p_clients": (string)[],"p_materials": (string)[],"p_suppliers": (string)[] }; Returns: undefined
                           },
"material_costs":
{ Args: Record<PropertyKey, never>; Returns: {
              "cost_c": number,"id": string
            }[]
                           },
"move_stock":
{ Args: { "p_cost": number,"p_kind": string,"p_material": string,"p_qty": number,"p_reason": string,"p_version": number }; Returns: number
                           },
"my_notify_prefs":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"workshop_deliveries":
{ Args: never; Returns: {
              "city": string,"client_city": string,"client_name": string,"client_phone": string,"courier": string,"created_at": string,"delivered_at": string,"driver_id": string,"id": string,"install": boolean,"items_n": number,"mode": Database["public"]['Enums']["delivery_mode"],"number": string,"order_id": string,"planned_on": string,"slot": string,"status": Database["public"]['Enums']["delivery_status"],"tracking": string,"tracking_url": string
            }[]
                           },
"workshop_lines":
{ Args: never; Returns: {
              "config_type": string,"id": string,"label": string,"order_id": string,"query": string,"shape": string,"slug": string,"spec_kind": string
            }[]
                           },
"workshop_orders":
{ Args: never; Returns: {
              "client_city": string,"client_name": string,"created_at": string,"done_n": number,"due_on": string,"id": string,"items_n": number,"number": string,"status": Database["public"]['Enums']["order_status"],"steps_n": number,"version": number
            }[]
                           },
"my_work":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"new_token":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"next_number":
{ Args: { "p_kind": string }; Returns: string
                           },
"notify_default":
{ Args: { "p_alert": string,"p_role": Database["public"]['Enums']["app_role"] }; Returns: boolean
                           },
"open_link":
{ Args: { "p_token": string }; Returns: {
              "created_at": string,
"expires_at": string | null,
"id": string,
"quote_id": string | null,
"request_id": string | null,
"token": string,
"updated_at": string,
"updated_by": string | null,
"version": number
            }
                          SetofOptions: {
        from: "*"
        to: "client_links"
        isOneToOne: true
        isSetofReturn: false
      } },
"order_cost":
{ Args: { "p_order": string }; Returns: Record<string, unknown>
                           },
"order_money":
{ Args: { "p_order": string }; Returns: Record<string, unknown>
                           },
"order_rate":
{ Args: { "p_device"?: string,"p_ip_hash"?: string }; Returns: undefined
                           },
"order_work":
{ Args: { "p_client": boolean,"p_order": string }; Returns: Json
                           },
"payment_link_view":
{ Args: { "p_token": string }; Returns: {
              "amount_c": number,"client_email": string,"client_name": string,"client_phone": string,"kind": Database["public"]['Enums']["pay_kind"],"lang": string,"oid": string,"order_number": string,"status": string
            }[]
                           },
"public_reviews":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"product_reviews":
{ Args: { "p_slug": string }; Returns: Json
                           },
"review_asks":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"client_review_photo":
{ Args: { "p_photo": string | null,"p_token": string }; Returns: string
                           },
"purchase_costs":
{ Args: { "p_id": string }; Returns: {
              "id": string,"unit_cost_c": number
            }[]
                           },
"client_gallery":
{ Args: { "p_ok": boolean,"p_token": string }; Returns: (string)[]
                           },
"gallery_answer":
{ Args: { "o": Omit<Database["public"]['Tables']["orders"]['Row'], Database["public"]['Tables']["orders"]['ComputedFields']>,"p_by": string,"p_ok": boolean }; Returns: (string)[]
                           },
"public_gallery":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"publish_gallery_photo":
{ Args: { "p_caption_en": string,"p_caption_fr": string,"p_height": number,"p_path": string,"p_photo": string,"p_width": number }; Returns: string
                           },
"set_gallery_ok":
{ Args: { "p_ok": boolean,"p_order": string }; Returns: (string)[]
                           },
"unpublish_gallery_photo":
{ Args: { "p_photo": string }; Returns: string
                           },
"client_view_reviews":
{ Args: { "p_token": string }; Returns: Json
                           },
"purge_demo":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"set_demo_end":
{ Args: { "p_ends_at": string }; Returns: undefined
                           },
"push_recipients":
{ Args: { "p_alert": string,"p_user"?: string }; Returns: {
              "auth": string,"endpoint": string,"id": string,"p256dh": string,"user_id": string
            }[]
                           },
"push_result":
{ Args: { "p_id": string,"p_result": string }; Returns: undefined
                           },
"push_subscribe":
{ Args: { "p_auth": string,"p_endpoint": string,"p_label": string,"p_p256dh": string }; Returns: string
                           },
"put_quote_lines":
{ Args: { "p_lines": Json,"p_quote": string }; Returns: number
                           },
"quote_root":
{ Args: { "p_quote": string }; Returns: string
                           },
"receive_purchase":
{ Args: { "p_id": string,"p_lines": Json,"p_version": number }; Returns: string
                           },
"record_cmi_payment":
{ Args: { "p_amount": number,"p_external_id": string,"p_oid": string }; Returns: string
                           },
"record_payment":
{ Args: { "p_amount": number,"p_kind": Database["public"]['Enums']["pay_kind"],"p_method": Database["public"]['Enums']["pay_method"],"p_note": string,"p_on": string,"p_order": string }; Returns: string
                           },
"record_shop_payment":
{ Args: { "p_amount_c": number,"p_method": Database["public"]['Enums']["pay_method"],"p_note": string,"p_on": string,"p_ref": string }; Returns: string
                           },
"record_shop_cmi_payment":
{ Args: { "p_amount_c": number,"p_external_id": string,"p_ref": string }; Returns: string
                           },
"reserve_by_hand":
{ Args: { "p_material": string,"p_order": string,"p_qty": number }; Returns: undefined
                           },
"reserve_order":
{ Args: { "p_needs": Json,"p_order": string }; Returns: Json
                           },
"reset_client_link":
{ Args: { "p_link": string }; Returns: string
                           },
"revise_quote":
{ Args: { "p_id": string }; Returns: string
                           },
"save_appointment":
{ Args: { "p": Json,"p_id": string,"p_version": number }; Returns: string
                           },
"save_delivery":
{ Args: { "p": Json,"p_id": string,"p_order": string,"p_version": number }; Returns: string
                           },
"save_material":
{ Args: { "p": Json,"p_id": string,"p_version": number }; Returns: string
                           },
"save_purchase":
{ Args: { "p": Json,"p_id": string,"p_version": number }; Returns: string
                           },
"save_quote":
{ Args: { "p": Json,"p_id": string,"p_version": number }; Returns: number
                           },
"save_supplier":
{ Args: { "p": Json,"p_id": string,"p_version": number }; Returns: string
                           },
"send_purchase":
{ Args: { "p_id": string,"p_version": number }; Returns: undefined
                           },
"send_quote":
{ Args: { "p_channel": string,"p_id": string,"p_version": number }; Returns: undefined
                           },
"set_item_steps":
{ Args: { "p_item": string,"p_steps": (Database["public"]['Enums']["step_kind"])[] }; Returns: undefined
                           },
"shop_cmi_short":
{ Args: Record<PropertyKey, never>; Returns: {
              "card_c": number,"paid_c": number,"ref": string
            }[]
                           },
"shop_unrecorded_c":
{ Args: { "p_shop": string }; Returns: number
                           },
"show_order_photo":
{ Args: { "p_photo": string,"p_shown": boolean }; Returns: undefined
                           },
"steps_for":
{ Args: { "p_design": Json }; Returns: (Database["public"]['Enums']["step_kind"])[]
                           },
"request_rate":
{ Args: { "p_ip_hash"?: string }; Returns: undefined
                           },
"submit_request":
{ Args: { "p": Json }; Returns: {
              "duplicate_of": string,"id": string,"number": string,"spam": boolean
            }[]
                           },
"enter_request":
{ Args: { "p": Json }; Returns: {
              "client_new": boolean,"duplicate_of": string,"number": string
            }[]
                           },
"take_rate_limit":
{ Args: { "p_key": string,"p_max": number,"p_window": string }; Returns: boolean
                           },
"tick_step":
{ Args: { "p_done": boolean,"p_step": string }; Returns: Json
                           },
"today_local":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"void_payment":
{ Args: { "p_payment": string,"p_reason": string }; Returns: undefined
                           },
"whatsapp_inbound":
{ Args: { "p_msg": Json }; Returns: Json
                           },
"whatsapp_window":
{ Args: { "p_now": string,"p_phone": string }; Returns: string
                           }
          }
          Enums: {
            "app_role": "owner"|"manager"|"staff"|"artisan"|"accountant","appointment_kind": "measure"|"showroom","appointment_status": "planned"|"done"|"missed"|"cancelled","call_outcome": "no_answer"|"call_back"|"quote_given"|"other","client_kind": "private"|"pro","delivery_mode": "van"|"courier","delivery_status": "planned"|"out"|"delivered"|"cancelled","event_kind": "whatsapp"|"call"|"email"|"note"|"status"|"assign"|"auto_reply"|"quote"|"visit"|"whatsapp_in","line_kind": "item"|"delivery"|"install"|"other","link_status": "open"|"paid"|"cancelled","material_kind": "glass"|"frame"|"led"|"driver"|"antifog"|"mount"|"fixing"|"packaging"|"other","move_kind": "receive"|"use"|"adjust"|"count"|"unuse","order_event_kind": "created"|"note"|"whatsapp"|"call"|"email"|"status"|"due"|"payment"|"payment_void"|"courier_paid"|"price"|"cancel"|"pay_link"|"pay_link_cancel"|"step"|"photo"|"delivery"|"invoice"|"credit_note","order_status": "confirmed"|"in_production"|"ready"|"out_for_delivery"|"delivered"|"done"|"on_hold"|"cancelled","pay_kind": "deposit"|"balance"|"other"|"refund","pay_method": "transfer"|"cash"|"card_terminal"|"cheque"|"cod"|"cmi","pay_state": "received"|"held_by_courier","purchase_status": "draft"|"sent"|"partial"|"received"|"cancelled","quote_status": "draft"|"sent"|"accepted"|"declined"|"superseded","request_source": "configurator"|"contact"|"pro"|"whatsapp"|"phone"|"showroom"|"other","request_status": "new"|"waiting"|"quoted"|"won"|"lost"|"spam","reservation_state": "reserved"|"used"|"released","shop_order_status": "new"|"confirmed"|"deposit_paid"|"in_production"|"ready"|"delivered"|"cancelled","shop_payment_status": "unpaid"|"deposit_paid"|"paid"|"refunded","step_kind": "cut"|"frame"|"glass"|"led"|"antifog"|"check"|"pack","stock_unit": "m2"|"m"|"piece","invoice_kind": "invoice"|"credit"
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
            "app_role": ["owner", "manager", "staff", "artisan", "accountant"],"appointment_kind": ["measure", "showroom"],"appointment_status": ["planned", "done", "missed", "cancelled"],"call_outcome": ["no_answer", "call_back", "quote_given", "other"],"client_kind": ["private", "pro"],"delivery_mode": ["van", "courier"],"delivery_status": ["planned", "out", "delivered", "cancelled"],"event_kind": ["whatsapp", "call", "email", "note", "status", "assign", "auto_reply", "quote", "visit", "whatsapp_in"],"line_kind": ["item", "delivery", "install", "other"],"link_status": ["open", "paid", "cancelled"],"material_kind": ["glass", "frame", "led", "driver", "antifog", "mount", "fixing", "packaging", "other"],"move_kind": ["receive", "use", "adjust", "count", "unuse"],"order_event_kind": ["created", "note", "whatsapp", "call", "email", "status", "due", "payment", "payment_void", "courier_paid", "price", "cancel", "pay_link", "pay_link_cancel", "step", "photo", "delivery", "invoice", "credit_note"],"order_status": ["confirmed", "in_production", "ready", "out_for_delivery", "delivered", "done", "on_hold", "cancelled"],"pay_kind": ["deposit", "balance", "other", "refund"],"pay_method": ["transfer", "cash", "card_terminal", "cheque", "cod", "cmi"],"pay_state": ["received", "held_by_courier"],"purchase_status": ["draft", "sent", "partial", "received", "cancelled"],"quote_status": ["draft", "sent", "accepted", "declined", "superseded"],"request_source": ["configurator", "contact", "pro", "whatsapp", "phone", "showroom", "other"],"request_status": ["new", "waiting", "quoted", "won", "lost", "spam"],"reservation_state": ["reserved", "used", "released"],"shop_order_status": ["new", "confirmed", "deposit_paid", "in_production", "ready", "delivered", "cancelled"],"shop_payment_status": ["unpaid", "deposit_paid", "paid", "refunded"],"step_kind": ["cut", "frame", "glass", "led", "antifog", "check", "pack"],"stock_unit": ["m2", "m", "piece"],"invoice_kind": ["invoice", "credit"]
          }
        }
} as const
