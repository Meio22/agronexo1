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
    PostgrestVersion: "12.2.3"
  }
  public: {
    Tables: {
      accounts_payable: {
        Row: {
          amount: number
          bank_account_id: string | null
          cashflow_integration_id: string | null
          created_at: string
          description: string
          document_number: string | null
          due_date: string
          id: string
          integrated_to_cashflow: boolean
          notes: string | null
          organization_id: string | null
          payment_date: string | null
          payment_method: string | null
          project_id: string | null
          status: string
          supplier: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          bank_account_id?: string | null
          cashflow_integration_id?: string | null
          created_at?: string
          description: string
          document_number?: string | null
          due_date: string
          id?: string
          integrated_to_cashflow?: boolean
          notes?: string | null
          organization_id?: string | null
          payment_date?: string | null
          payment_method?: string | null
          project_id?: string | null
          status?: string
          supplier: string
          updated_at?: string
        }
        Update: {
          amount?: number
          bank_account_id?: string | null
          cashflow_integration_id?: string | null
          created_at?: string
          description?: string
          document_number?: string | null
          due_date?: string
          id?: string
          integrated_to_cashflow?: boolean
          notes?: string | null
          organization_id?: string | null
          payment_date?: string | null
          payment_method?: string | null
          project_id?: string | null
          status?: string
          supplier?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_payable_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_payable_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_payable_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      accounts_receivable: {
        Row: {
          amount: number
          bank_account_id: string | null
          cashflow_integration_id: string | null
          created_at: string
          customer: string
          description: string
          document_number: string | null
          due_date: string
          id: string
          integrated_to_cashflow: boolean
          notes: string | null
          organization_id: string | null
          payment_method: string | null
          project_id: string | null
          receipt_date: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          bank_account_id?: string | null
          cashflow_integration_id?: string | null
          created_at?: string
          customer: string
          description: string
          document_number?: string | null
          due_date: string
          id?: string
          integrated_to_cashflow?: boolean
          notes?: string | null
          organization_id?: string | null
          payment_method?: string | null
          project_id?: string | null
          receipt_date?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          bank_account_id?: string | null
          cashflow_integration_id?: string | null
          created_at?: string
          customer?: string
          description?: string
          document_number?: string | null
          due_date?: string
          id?: string
          integrated_to_cashflow?: boolean
          notes?: string | null
          organization_id?: string | null
          payment_method?: string | null
          project_id?: string | null
          receipt_date?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_receivable_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_receivable_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_receivable_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      api_usage_log: {
        Row: {
          action: string | null
          created_at: string
          error: string | null
          id: string
          organization_id: string
          quantity: number
          service: string
          success: boolean
        }
        ComputedFields: never
        Insert: {
          action?: string | null
          created_at?: string
          error?: string | null
          id?: string
          organization_id: string
          quantity?: number
          service: string
          success?: boolean
        }
        Update: {
          action?: string | null
          created_at?: string
          error?: string | null
          id?: string
          organization_id?: string
          quantity?: number
          service?: string
          success?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "api_usage_log_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_accounts: {
        Row: {
          account_holder: string
          account_number: string
          account_purpose: string
          agency: string
          bank_name: string
          bank_number: string | null
          created_at: string
          id: string
          organization_id: string | null
          project_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_holder: string
          account_number: string
          account_purpose: string
          agency: string
          bank_name: string
          bank_number?: string | null
          created_at?: string
          id?: string
          organization_id?: string | null
          project_id?: string | null
          updated_at?: string
        }
        Update: {
          account_holder?: string
          account_number?: string
          account_purpose?: string
          agency?: string
          bank_name?: string
          bank_number?: string | null
          created_at?: string
          id?: string
          organization_id?: string | null
          project_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_accounts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_accounts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_reconciliation: {
        Row: {
          bank_account_id: string | null
          bank_amount: number
          bank_description: string | null
          bank_statement_date: string
          created_at: string
          id: string
          notes: string | null
          reconciliation_status: string
          system_transaction_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bank_account_id?: string | null
          bank_amount: number
          bank_description?: string | null
          bank_statement_date: string
          created_at?: string
          id?: string
          notes?: string | null
          reconciliation_status?: string
          system_transaction_id?: string | null
          updated_at?: string
        }
        Update: {
          bank_account_id?: string | null
          bank_amount?: number
          bank_description?: string | null
          bank_statement_date?: string
          created_at?: string
          id?: string
          notes?: string | null
          reconciliation_status?: string
          system_transaction_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_reconciliation_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      campanhas_disparo: {
        Row: {
          created_at: string | null
          enviados: number | null
          erros: number | null
          id: string
          intervalo_segundos: number | null
          mensagem: string
          nome: string
          organization_id: string
          status: string | null
          tipo_destinatario: string | null
          total_destinatarios: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          enviados?: number | null
          erros?: number | null
          id?: string
          intervalo_segundos?: number | null
          mensagem: string
          nome: string
          organization_id: string
          status?: string | null
          tipo_destinatario?: string | null
          total_destinatarios?: number | null
        }
        Update: {
          created_at?: string | null
          enviados?: number | null
          erros?: number | null
          id?: string
          intervalo_segundos?: number | null
          mensagem?: string
          nome?: string
          organization_id?: string
          status?: string | null
          tipo_destinatario?: string | null
          total_destinatarios?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "campanhas_disparo_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_inflows: {
        Row: {
          amount: number
          bank_account_id: string | null
          created_at: string
          description: string
          id: string
          member_id: string | null
          organization_id: string | null
          organization_ref_id: string | null
          origin: string
          payment_method: string
          project_id: string | null
          receipt_date: string
          receipt_file_path: string | null
          revenue_type_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          bank_account_id?: string | null
          created_at?: string
          description: string
          id?: string
          member_id?: string | null
          organization_id?: string | null
          organization_ref_id?: string | null
          origin: string
          payment_method: string
          project_id?: string | null
          receipt_date: string
          receipt_file_path?: string | null
          revenue_type_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          bank_account_id?: string | null
          created_at?: string
          description?: string
          id?: string
          member_id?: string | null
          organization_id?: string | null
          organization_ref_id?: string | null
          origin?: string
          payment_method?: string
          project_id?: string | null
          receipt_date?: string
          receipt_file_path?: string | null
          revenue_type_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_inflows_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_inflows_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_inflows_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_inflows_organization_ref_id_fkey"
            columns: ["organization_ref_id"]
            isOneToOne: false
            referencedRelation: "member_organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_inflows_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_inflows_revenue_type_id_fkey"
            columns: ["revenue_type_id"]
            isOneToOne: false
            referencedRelation: "revenue_types"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_outflows: {
        Row: {
          amount: number
          bank_account_id: string | null
          beneficiary: string
          created_at: string
          description: string
          destination: string
          expense_type_id: string | null
          id: string
          member_id: string | null
          organization_id: string | null
          organization_ref_id: string | null
          payment_date: string
          payment_file_path: string | null
          payment_method: string
          project_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          bank_account_id?: string | null
          beneficiary: string
          created_at?: string
          description: string
          destination: string
          expense_type_id?: string | null
          id?: string
          member_id?: string | null
          organization_id?: string | null
          organization_ref_id?: string | null
          payment_date: string
          payment_file_path?: string | null
          payment_method: string
          project_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          bank_account_id?: string | null
          beneficiary?: string
          created_at?: string
          description?: string
          destination?: string
          expense_type_id?: string | null
          id?: string
          member_id?: string | null
          organization_id?: string | null
          organization_ref_id?: string | null
          payment_date?: string
          payment_file_path?: string | null
          payment_method?: string
          project_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_outflows_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_outflows_expense_type_id_fkey"
            columns: ["expense_type_id"]
            isOneToOne: false
            referencedRelation: "expense_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_outflows_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_outflows_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_outflows_organization_ref_id_fkey"
            columns: ["organization_ref_id"]
            isOneToOne: false
            referencedRelation: "member_organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_outflows_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      cashflow_attachments: {
        Row: {
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          file_type: string | null
          id: string
          inflow_id: string | null
          organization_id: string | null
          outflow_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          inflow_id?: string | null
          organization_id?: string | null
          outflow_id?: string | null
        }
        Update: {
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          inflow_id?: string | null
          organization_id?: string | null
          outflow_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cashflow_attachments_inflow_id_fkey"
            columns: ["inflow_id"]
            isOneToOne: false
            referencedRelation: "cash_inflows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cashflow_attachments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cashflow_attachments_outflow_id_fkey"
            columns: ["outflow_id"]
            isOneToOne: false
            referencedRelation: "cash_outflows"
            referencedColumns: ["id"]
          },
        ]
      }
      catalogo_config: {
        Row: {
          ativo: boolean
          cor_primaria: string | null
          created_at: string
          descricao: string | null
          id: string
          logo_url: string | null
          modo_compra: string
          organization_id: string
          rodape_cnpj: string | null
          rodape_email: string | null
          rodape_endereco: string | null
          rodape_nome: string | null
          titulo_personalizado: string | null
          updated_at: string
          whatsapp_numero: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          cor_primaria?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          logo_url?: string | null
          modo_compra?: string
          organization_id: string
          rodape_cnpj?: string | null
          rodape_email?: string | null
          rodape_endereco?: string | null
          rodape_nome?: string | null
          titulo_personalizado?: string | null
          updated_at?: string
          whatsapp_numero?: string | null
        }
        Update: {
          ativo?: boolean
          cor_primaria?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          logo_url?: string | null
          modo_compra?: string
          organization_id?: string
          rodape_cnpj?: string | null
          rodape_email?: string | null
          rodape_endereco?: string | null
          rodape_nome?: string | null
          titulo_personalizado?: string | null
          updated_at?: string
          whatsapp_numero?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "catalogo_config_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      chatbot_agents: {
        Row: {
          agent_type: string
          created_at: string | null
          id: string
          is_active: boolean | null
          max_tokens: number | null
          model: string | null
          name: string | null
          organization_id: string
          system_prompt: string
          temperature: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          agent_type?: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          max_tokens?: number | null
          model?: string | null
          name?: string | null
          organization_id: string
          system_prompt?: string
          temperature?: number | null
          updated_at?: string | null
        }
        Update: {
          agent_type?: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          max_tokens?: number | null
          model?: string | null
          name?: string | null
          organization_id?: string
          system_prompt?: string
          temperature?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_agents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      client_delivery_request_items: {
        Row: {
          contract_product_id: string | null
          created_at: string
          id: string
          product_type: string
          quantity: number
          request_id: string
          unit: string
          value_per_unit: number
        }
        ComputedFields: never
        Insert: {
          contract_product_id?: string | null
          created_at?: string
          id?: string
          product_type: string
          quantity: number
          request_id: string
          unit?: string
          value_per_unit?: number
        }
        Update: {
          contract_product_id?: string | null
          created_at?: string
          id?: string
          product_type?: string
          quantity?: number
          request_id?: string
          unit?: string
          value_per_unit?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_delivery_request_items_contract_product_id_fkey"
            columns: ["contract_product_id"]
            isOneToOne: false
            referencedRelation: "contract_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_delivery_request_items_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "client_delivery_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      client_delivery_requests: {
        Row: {
          contract_id: string
          created_at: string
          delivery_point_id: string | null
          delivery_route_out_id: string | null
          id: string
          notes: string | null
          organization_id: string
          requested_by: string | null
          requested_date: string
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          delivery_point_id?: string | null
          delivery_route_out_id?: string | null
          id?: string
          notes?: string | null
          organization_id: string
          requested_by?: string | null
          requested_date: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          delivery_point_id?: string | null
          delivery_route_out_id?: string | null
          id?: string
          notes?: string | null
          organization_id?: string
          requested_by?: string | null
          requested_date?: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_delivery_requests_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_delivery_requests_delivery_route_out_id_fkey"
            columns: ["delivery_route_out_id"]
            isOneToOne: false
            referencedRelation: "delivery_routes_out"
            referencedColumns: ["id"]
          },
        ]
      }
      client_menu_items: {
        Row: {
          contract_product_id: string
          created_at: string
          id: string
          menu_id: string
          qty_per_person: number
        }
        ComputedFields: never
        Insert: {
          contract_product_id: string
          created_at?: string
          id?: string
          menu_id: string
          qty_per_person: number
        }
        Update: {
          contract_product_id?: string
          created_at?: string
          id?: string
          menu_id?: string
          qty_per_person?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_menu_items_contract_product_id_fkey"
            columns: ["contract_product_id"]
            isOneToOne: false
            referencedRelation: "contract_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_menu_items_menu_id_fkey"
            columns: ["menu_id"]
            isOneToOne: false
            referencedRelation: "client_menus"
            referencedColumns: ["id"]
          },
        ]
      }
      client_menus: {
        Row: {
          contract_id: string
          created_at: string
          id: string
          meal: string
          menu_date: string
          notes: string | null
          organization_id: string
          people: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          id?: string
          meal?: string
          menu_date: string
          notes?: string | null
          organization_id: string
          people?: number
          status?: string
          updated_at?: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          id?: string
          meal?: string
          menu_date?: string
          notes?: string | null
          organization_id?: string
          people?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_menus_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      client_notifications: {
        Row: {
          body: string
          contract_id: string
          created_at: string
          dedup_key: string | null
          id: string
          kind: string
          link: string | null
          organization_id: string
          push_sent_at: string | null
          read_at: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          contract_id: string
          created_at?: string
          dedup_key?: string | null
          id?: string
          kind: string
          link?: string | null
          organization_id: string
          push_sent_at?: string | null
          read_at?: string | null
          title: string
        }
        Update: {
          body?: string
          contract_id?: string
          created_at?: string
          dedup_key?: string | null
          id?: string
          kind?: string
          link?: string | null
          organization_id?: string
          push_sent_at?: string | null
          read_at?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_notifications_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      client_push_tokens: {
        Row: {
          contract_id: string
          created_at: string
          id: string
          token: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          id?: string
          token: string
          user_agent?: string | null
          user_id?: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          id?: string
          token?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_push_tokens_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      client_stock_movements: {
        Row: {
          confirmed_received: boolean
          contract_id: string
          contract_product_id: string
          created_at: string
          created_by: string | null
          expires_on: string | null
          id: string
          kind: string
          movement_date: string
          notes: string | null
          organization_id: string
          origin: string
          quantity: number
          ref_key: string | null
        }
        ComputedFields: never
        Insert: {
          confirmed_received?: boolean
          contract_id: string
          contract_product_id: string
          created_at?: string
          created_by?: string | null
          expires_on?: string | null
          id?: string
          kind: string
          movement_date?: string
          notes?: string | null
          organization_id: string
          origin?: string
          quantity: number
          ref_key?: string | null
        }
        Update: {
          confirmed_received?: boolean
          contract_id?: string
          contract_product_id?: string
          created_at?: string
          created_by?: string | null
          expires_on?: string | null
          id?: string
          kind?: string
          movement_date?: string
          notes?: string | null
          organization_id?: string
          origin?: string
          quantity?: number
          ref_key?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_stock_movements_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_stock_movements_contract_product_id_fkey"
            columns: ["contract_product_id"]
            isOneToOne: false
            referencedRelation: "contract_products"
            referencedColumns: ["id"]
          },
        ]
      }
      client_stock_settings: {
        Row: {
          contract_id: string
          contract_product_id: string
          created_at: string
          id: string
          min_quantity: number
          organization_id: string
          shelf_life_days: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          contract_product_id: string
          created_at?: string
          id?: string
          min_quantity?: number
          organization_id: string
          shelf_life_days?: number | null
          updated_at?: string
        }
        Update: {
          contract_id?: string
          contract_product_id?: string
          created_at?: string
          id?: string
          min_quantity?: number
          organization_id?: string
          shelf_life_days?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_stock_settings_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_stock_settings_contract_product_id_fkey"
            columns: ["contract_product_id"]
            isOneToOne: false
            referencedRelation: "contract_products"
            referencedColumns: ["id"]
          },
        ]
      }
      communities: {
        Row: {
          city: string | null
          created_at: string
          id: string
          name: string
          organization_id: string | null
          state: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          id?: string
          name: string
          organization_id?: string | null
          state?: string | null
          updated_at?: string
        }
        Update: {
          city?: string | null
          created_at?: string
          id?: string
          name?: string
          organization_id?: string | null
          state?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "communities_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_product_members: {
        Row: {
          contract_product_id: string
          created_at: string
          id: string
          member_id: string
          organization_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contract_product_id: string
          created_at?: string
          id?: string
          member_id: string
          organization_id?: string | null
          updated_at?: string
        }
        Update: {
          contract_product_id?: string
          created_at?: string
          id?: string
          member_id?: string
          organization_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_product_members_contract_product_id_fkey"
            columns: ["contract_product_id"]
            isOneToOne: false
            referencedRelation: "contract_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_product_members_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_product_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_product_member_months: {
        Row: {
          contract_product_id: string
          member_id: string
          mes: string
          organization_id: string
          quantity: number
        }
        ComputedFields: never
        Insert: {
          contract_product_id: string
          member_id: string
          mes: string
          organization_id: string
          quantity: number
        }
        Update: {
          contract_product_id?: string
          member_id?: string
          mes?: string
          organization_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_product_member_month_contract_product_id_member_i_fkey"
            columns: ["contract_product_id", "member_id"]
            isOneToOne: false
            referencedRelation: "contract_product_members"
            referencedColumns: ["contract_product_id", "member_id"]
          },
        ]
      }
      contract_product_months: {
        Row: {
          contract_product_id: string
          mes: string
          organization_id: string
          quantity: number
        }
        ComputedFields: never
        Insert: {
          contract_product_id: string
          mes: string
          organization_id?: string
          quantity: number
        }
        Update: {
          contract_product_id?: string
          mes?: string
          organization_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_product_months_contract_product_id_fkey"
            columns: ["contract_product_id"]
            isOneToOne: false
            referencedRelation: "contract_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_product_months_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_products: {
        Row: {
          contract_id: string
          created_at: string
          id: string
          notes: string | null
          organization_id: string | null
          product_type: string
          quantity: number
          total_value: number | null
          unit: string
          updated_at: string
          used_quantity: number
          value_per_unit: number
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          id?: string
          notes?: string | null
          organization_id?: string | null
          product_type: string
          quantity: number
          total_value?: never
          unit?: string
          updated_at?: string
          used_quantity?: number
          value_per_unit: number
        }
        Update: {
          contract_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          organization_id?: string | null
          product_type?: string
          quantity?: number
          total_value?: never
          unit?: string
          updated_at?: string
          used_quantity?: number
          value_per_unit?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_products_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_products_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          assinado_em: string | null
          canal: string | null
          chamada: string | null
          cliente_id: string | null
          contract_file_path: string | null
          created_at: string
          delivered_at: string | null
          description: string | null
          encerrada_em: string | null
          end_date: string | null
          etapa: string
          forma: string
          id: string
          is_active: boolean
          name: string
          numero: string | null
          organization_id: string | null
          prazo_resposta: string | null
          radar_chamada_id: string | null
          start_date: string | null
          total_value: number | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assinado_em?: string | null
          canal?: string | null
          chamada?: string | null
          cliente_id?: string | null
          contract_file_path?: string | null
          created_at?: string
          delivered_at?: string | null
          description?: string | null
          encerrada_em?: string | null
          end_date?: string | null
          etapa?: string
          forma?: string
          id?: string
          is_active?: boolean
          name: string
          numero?: string | null
          organization_id?: string | null
          prazo_resposta?: string | null
          radar_chamada_id?: string | null
          start_date?: string | null
          total_value?: number | null
          type: string
          updated_at?: string
        }
        Update: {
          assinado_em?: string | null
          canal?: string | null
          chamada?: string | null
          cliente_id?: string | null
          contract_file_path?: string | null
          created_at?: string
          delivered_at?: string | null
          description?: string | null
          encerrada_em?: string | null
          end_date?: string | null
          etapa?: string
          forma?: string
          id?: string
          is_active?: boolean
          name?: string
          numero?: string | null
          organization_id?: string | null
          prazo_resposta?: string | null
          radar_chamada_id?: string | null
          start_date?: string | null
          total_value?: number | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contracts_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "nfe_destinatarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_radar_chamada_id_fkey"
            columns: ["radar_chamada_id"]
            isOneToOne: false
            referencedRelation: "radar_chamadas"
            referencedColumns: ["id"]
          },
        ]
      }
      conversas_whatsapp: {
        Row: {
          bot_enabled: boolean
          contato_foto_url: string | null
          contato_nome: string | null
          contato_telefone: string
          created_at: string | null
          id: string
          instance_type: string
          nao_lidas: number | null
          organization_id: string
          status: string | null
          ultima_mensagem: string | null
          ultima_mensagem_at: string | null
        }
        ComputedFields: never
        Insert: {
          bot_enabled?: boolean
          contato_foto_url?: string | null
          contato_nome?: string | null
          contato_telefone: string
          created_at?: string | null
          id?: string
          instance_type?: string
          nao_lidas?: number | null
          organization_id: string
          status?: string | null
          ultima_mensagem?: string | null
          ultima_mensagem_at?: string | null
        }
        Update: {
          bot_enabled?: boolean
          contato_foto_url?: string | null
          contato_nome?: string | null
          contato_telefone?: string
          created_at?: string | null
          id?: string
          instance_type?: string
          nao_lidas?: number | null
          organization_id?: string
          status?: string | null
          ultima_mensagem?: string | null
          ultima_mensagem_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversas_whatsapp_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_opportunities: {
        Row: {
          created_at: string
          items: Json
          months: number
          organization_id: string
          region: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          items: Json
          months: number
          organization_id: string
          region?: string | null
        }
        Update: {
          created_at?: string
          items?: Json
          months?: number
          organization_id?: string
          region?: string | null
        }
        Relationships: []
      }
      automation_runs: {
        Row: {
          audience_label: string | null
          campaign_id: string | null
          created_at: string
          error: string | null
          id: string
          key: string
          message: string | null
          organization_id: string
          people: number
          refs: string[]
          slot: string
          status: string
        }
        ComputedFields: never
        Insert: {
          audience_label?: string | null
          campaign_id?: string | null
          created_at?: string
          error?: string | null
          id?: string
          key: string
          message?: string | null
          organization_id: string
          people?: number
          refs?: string[]
          slot: string
          status?: string
        }
        Update: {
          audience_label?: string | null
          campaign_id?: string | null
          created_at?: string
          error?: string | null
          id?: string
          key?: string
          message?: string | null
          organization_id?: string
          people?: number
          refs?: string[]
          slot?: string
          status?: string
        }
        Relationships: []
      }
      automations: {
        Row: {
          emails: string[]
          enabled: boolean
          enabled_at: string | null
          key: string
          min_fit: number
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          emails?: string[]
          enabled?: boolean
          enabled_at?: string | null
          key: string
          min_fit?: number
          organization_id: string
        }
        Update: {
          emails?: string[]
          enabled?: boolean
          enabled_at?: string | null
          key?: string
          min_fit?: number
          organization_id?: string
        }
        Relationships: []
      }
      cooperative_document_versions: {
        Row: {
          document_id: string
          document_number: string | null
          expiry_date: string | null
          file_name: string | null
          file_path: string | null
          id: string
          issue_date: string | null
          issuer: string | null
          notes: string | null
          organization_id: string
          replaced_at: string
          replaced_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          document_id: string
          document_number?: string | null
          expiry_date?: string | null
          file_name?: string | null
          file_path?: string | null
          id?: string
          issue_date?: string | null
          issuer?: string | null
          notes?: string | null
          organization_id: string
          replaced_at?: string
          replaced_by?: string | null
          version: number
        }
        Update: {
          document_id?: string
          document_number?: string | null
          expiry_date?: string | null
          file_name?: string | null
          file_path?: string | null
          id?: string
          issue_date?: string | null
          issuer?: string | null
          notes?: string | null
          organization_id?: string
          replaced_at?: string
          replaced_by?: string | null
          version?: number
        }
        Relationships: []
      }
      qualification_items: {
        Row: {
          created_at: string
          document_id: string | null
          document_types: string[]
          id: string
          item_key: string | null
          name: string
          not_applicable: boolean
          notes: string | null
          organization_id: string
          per_call: boolean
          position: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_id?: string | null
          document_types?: string[]
          id?: string
          item_key?: string | null
          name: string
          not_applicable?: boolean
          notes?: string | null
          organization_id: string
          per_call?: boolean
          position?: number
        }
        Update: {
          created_at?: string
          document_id?: string | null
          document_types?: string[]
          id?: string
          item_key?: string | null
          name?: string
          not_applicable?: boolean
          notes?: string | null
          organization_id?: string
          per_call?: boolean
          position?: number
        }
        Relationships: []
      }
      cooperative_documents: {
        Row: {
          created_at: string
          created_by: string | null
          custom_type_label: string | null
          document_number: string | null
          document_type: Database["public"]["Enums"]["cooperative_document_type"]
          expiry_date: string | null
          file_name: string | null
          file_path: string | null
          id: string
          issue_date: string | null
          issuer: string | null
          name: string
          notes: string | null
          organization_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          custom_type_label?: string | null
          document_number?: string | null
          document_type: Database["public"]["Enums"]["cooperative_document_type"]
          expiry_date?: string | null
          file_name?: string | null
          file_path?: string | null
          id?: string
          issue_date?: string | null
          issuer?: string | null
          name: string
          notes?: string | null
          organization_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          custom_type_label?: string | null
          document_number?: string | null
          document_type?: Database["public"]["Enums"]["cooperative_document_type"]
          expiry_date?: string | null
          file_name?: string | null
          file_path?: string | null
          id?: string
          issue_date?: string | null
          issuer?: string | null
          name?: string
          notes?: string | null
          organization_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "cooperative_documents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      cooperative_participation: {
        Row: {
          created_at: string
          id: string
          installment_type: string | null
          member_id: string
          organization_id: string | null
          payment_date: string | null
          payment_proof_file_path: string | null
          payment_proof_path: string | null
          payment_start_date: string | null
          quota_value: number | null
          total_installments: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          installment_type?: string | null
          member_id: string
          organization_id?: string | null
          payment_date?: string | null
          payment_proof_file_path?: string | null
          payment_proof_path?: string | null
          payment_start_date?: string | null
          quota_value?: number | null
          total_installments?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          installment_type?: string | null
          member_id?: string
          organization_id?: string | null
          payment_date?: string | null
          payment_proof_file_path?: string | null
          payment_proof_path?: string | null
          payment_start_date?: string | null
          quota_value?: number | null
          total_installments?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cooperative_participation_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cooperative_participation_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      cooperative_quota_payments: {
        Row: {
          amount: number
          cash_inflow_id: string | null
          cooperative_participation_id: string
          created_at: string
          discounted_amount: number
          due_date: string
          id: string
          installment_number: number
          notes: string | null
          organization_id: string | null
          payment_date: string | null
          payment_method: string | null
          payment_proof_file_path: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          cash_inflow_id?: string | null
          cooperative_participation_id: string
          created_at?: string
          discounted_amount?: number
          due_date: string
          id?: string
          installment_number: number
          notes?: string | null
          organization_id?: string | null
          payment_date?: string | null
          payment_method?: string | null
          payment_proof_file_path?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          cash_inflow_id?: string | null
          cooperative_participation_id?: string
          created_at?: string
          discounted_amount?: number
          due_date?: string
          id?: string
          installment_number?: number
          notes?: string | null
          organization_id?: string | null
          payment_date?: string | null
          payment_method?: string | null
          payment_proof_file_path?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cooperative_quota_payments_cash_inflow_id_fkey"
            columns: ["cash_inflow_id"]
            isOneToOne: false
            referencedRelation: "cash_inflows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cooperative_quota_payments_cooperative_participation_id_fkey"
            columns: ["cooperative_participation_id"]
            isOneToOne: false
            referencedRelation: "cooperative_participation"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cooperative_quota_payments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_leads: {
        Row: {
          avaliacao: number | null
          campanha_id: string | null
          categoria: string | null
          cep: string | null
          cidade: string | null
          cnpj: string | null
          convertido: boolean | null
          convertido_em: string | null
          created_at: string | null
          email: string | null
          empresa_contato: string | null
          endereco: Json | null
          estado: string | null
          id: string
          latitude: number | null
          longitude: number | null
          mensagem_ia: string | null
          motivo_ia: string | null
          nome: string
          notas: string | null
          observacoes: string | null
          organization_id: string
          origem: string | null
          porte: string | null
          potencial_mensal: number | null
          prioridade: Database["public"]["Enums"]["lead_prioridade"]
          produtos_sugeridos: string[] | null
          score: number | null
          status: Database["public"]["Enums"]["lead_status"]
          telefone: string | null
          triado_em: string | null
          updated_at: string | null
          website: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          avaliacao?: number | null
          campanha_id?: string | null
          categoria?: string | null
          cep?: string | null
          cidade?: string | null
          cnpj?: string | null
          convertido?: boolean | null
          convertido_em?: string | null
          created_at?: string | null
          email?: string | null
          empresa_contato?: string | null
          endereco?: Json | null
          estado?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          mensagem_ia?: string | null
          motivo_ia?: string | null
          nome: string
          notas?: string | null
          observacoes?: string | null
          organization_id: string
          origem?: string | null
          porte?: string | null
          potencial_mensal?: number | null
          prioridade?: Database["public"]["Enums"]["lead_prioridade"]
          produtos_sugeridos?: string[] | null
          score?: number | null
          status?: Database["public"]["Enums"]["lead_status"]
          telefone?: string | null
          triado_em?: string | null
          updated_at?: string | null
          website?: string | null
          whatsapp?: string | null
        }
        Update: {
          avaliacao?: number | null
          campanha_id?: string | null
          categoria?: string | null
          cep?: string | null
          cidade?: string | null
          cnpj?: string | null
          convertido?: boolean | null
          convertido_em?: string | null
          created_at?: string | null
          email?: string | null
          empresa_contato?: string | null
          endereco?: Json | null
          estado?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          mensagem_ia?: string | null
          motivo_ia?: string | null
          nome?: string
          notas?: string | null
          observacoes?: string | null
          organization_id?: string
          origem?: string | null
          porte?: string | null
          potencial_mensal?: number | null
          prioridade?: Database["public"]["Enums"]["lead_prioridade"]
          produtos_sugeridos?: string[] | null
          score?: number | null
          status?: Database["public"]["Enums"]["lead_status"]
          telefone?: string | null
          triado_em?: string | null
          updated_at?: string | null
          website?: string | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_leads_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      crops: {
        Row: {
          area_unit: string | null
          available_quantity: number | null
          created_at: string
          cultivation_area: number | null
          harvest_forecast_date: string | null
          id: string
          member_id: string
          notes: string | null
          organization_id: string | null
          planting_date: string | null
          product_type: string
          quantity_unit: string
          species_name: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area_unit?: string | null
          available_quantity?: number | null
          created_at?: string
          cultivation_area?: number | null
          harvest_forecast_date?: string | null
          id?: string
          member_id: string
          notes?: string | null
          organization_id?: string | null
          planting_date?: string | null
          product_type: string
          quantity_unit?: string
          species_name: string
          status?: string
          updated_at?: string
        }
        Update: {
          area_unit?: string | null
          available_quantity?: number | null
          created_at?: string
          cultivation_area?: number | null
          harvest_forecast_date?: string | null
          id?: string
          member_id?: string
          notes?: string | null
          organization_id?: string | null
          planting_date?: string | null
          product_type?: string
          quantity_unit?: string
          species_name?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crops_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crops_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_points: {
        Row: {
          address: string
          city: string | null
          contact_email: string | null
          contact_person: string | null
          contact_phone: string | null
          contract_id: string
          created_at: string
          delivery_instructions: string | null
          id: string
          is_active: boolean
          name: string
          organization_id: string | null
          state: string | null
          updated_at: string
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          address: string
          city?: string | null
          contact_email?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          contract_id: string
          created_at?: string
          delivery_instructions?: string | null
          id?: string
          is_active?: boolean
          name: string
          organization_id?: string | null
          state?: string | null
          updated_at?: string
          zip_code?: string | null
        }
        Update: {
          address?: string
          city?: string | null
          contact_email?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          contract_id?: string
          created_at?: string
          delivery_instructions?: string | null
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string | null
          state?: string | null
          updated_at?: string
          zip_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "delivery_points_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_points_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_route_items: {
        Row: {
          created_at: string
          delivery_point: string
          delivery_route_id: string
          id: string
          organization_id: string | null
          quantity: number
          stock_item_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delivery_point: string
          delivery_route_id: string
          id?: string
          organization_id?: string | null
          quantity: number
          stock_item_id: string
        }
        Update: {
          created_at?: string
          delivery_point?: string
          delivery_route_id?: string
          id?: string
          organization_id?: string | null
          quantity?: number
          stock_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_route_items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_routes: {
        Row: {
          created_at: string
          destination_center_id: string | null
          driver_id: string | null
          id: string
          notes: string | null
          organization_id: string | null
          origin_center_id: string | null
          route_date: string
          route_name: string
          status: string
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          destination_center_id?: string | null
          driver_id?: string | null
          id?: string
          notes?: string | null
          organization_id?: string | null
          origin_center_id?: string | null
          route_date: string
          route_name: string
          status?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          created_at?: string
          destination_center_id?: string | null
          driver_id?: string | null
          id?: string
          notes?: string | null
          organization_id?: string | null
          origin_center_id?: string | null
          route_date?: string
          route_name?: string
          status?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "delivery_routes_destination_center_id_fkey"
            columns: ["destination_center_id"]
            isOneToOne: false
            referencedRelation: "distribution_centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_routes_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_routes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_routes_origin_center_id_fkey"
            columns: ["origin_center_id"]
            isOneToOne: false
            referencedRelation: "distribution_centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_routes_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_routes_out: {
        Row: {
          created_at: string
          delivery_points: string[]
          destination_center_id: string | null
          driver_id: string | null
          id: string
          notes: string | null
          organization_id: string | null
          origin_center_id: string | null
          route_code: string
          route_date: string
          status: string
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delivery_points: string[]
          destination_center_id?: string | null
          driver_id?: string | null
          id?: string
          notes?: string | null
          organization_id?: string | null
          origin_center_id?: string | null
          route_code: string
          route_date: string
          status?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          created_at?: string
          delivery_points?: string[]
          destination_center_id?: string | null
          driver_id?: string | null
          id?: string
          notes?: string | null
          organization_id?: string | null
          origin_center_id?: string | null
          route_code?: string
          route_date?: string
          status?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "delivery_routes_out_destination_center_id_fkey"
            columns: ["destination_center_id"]
            isOneToOne: false
            referencedRelation: "distribution_centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_routes_out_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_routes_out_origin_center_id_fkey"
            columns: ["origin_center_id"]
            isOneToOne: false
            referencedRelation: "distribution_centers"
            referencedColumns: ["id"]
          },
        ]
      }
      disparo_mensagens: {
        Row: {
          campanha_id: string
          created_at: string | null
          destinatario_nome: string | null
          destinatario_telefone: string
          enviado_at: string | null
          erro_detalhe: string | null
          id: string
          mensagem: string
          organization_id: string
          status: string | null
        }
        ComputedFields: never
        Insert: {
          campanha_id: string
          created_at?: string | null
          destinatario_nome?: string | null
          destinatario_telefone: string
          enviado_at?: string | null
          erro_detalhe?: string | null
          id?: string
          mensagem: string
          organization_id: string
          status?: string | null
        }
        Update: {
          campanha_id?: string
          created_at?: string | null
          destinatario_nome?: string | null
          destinatario_telefone?: string
          enviado_at?: string | null
          erro_detalhe?: string | null
          id?: string
          mensagem?: string
          organization_id?: string
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "disparo_mensagens_campanha_id_fkey"
            columns: ["campanha_id"]
            isOneToOne: false
            referencedRelation: "campanhas_disparo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disparo_mensagens_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      distribution_centers: {
        Row: {
          address: string | null
          city: string | null
          contact_person: string | null
          contact_phone: string | null
          created_at: string
          id: string
          is_active: boolean
          latitude: number | null
          longitude: number | null
          name: string
          notes: string | null
          organization_id: string | null
          state: string | null
          type: string
          updated_at: string
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          name: string
          notes?: string | null
          organization_id?: string | null
          state?: string | null
          type?: string
          updated_at?: string
          zip_code?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          name?: string
          notes?: string | null
          organization_id?: string | null
          state?: string | null
          type?: string
          updated_at?: string
          zip_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "distribution_centers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      drivers: {
        Row: {
          created_at: string
          email: string | null
          id: string
          is_active: boolean
          license_number: string | null
          name: string
          organization_id: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          license_number?: string | null
          name: string
          organization_id?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          license_number?: string | null
          name?: string
          organization_id?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "drivers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_types: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          organization_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          organization_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_types_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      external_users: {
        Row: {
          contract_id: string
          created_at: string
          id: string
          is_active: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "external_users_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      government_entities: {
        Row: {
          address: string | null
          city: string | null
          cnpj: string
          contact_email: string | null
          contact_person: string | null
          contact_phone: string | null
          created_at: string
          entity_type: string
          id: string
          is_active: boolean
          name: string
          organization_id: string | null
          state: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          cnpj: string
          contact_email?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          created_at?: string
          entity_type: string
          id?: string
          is_active?: boolean
          name: string
          organization_id?: string | null
          state?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          cnpj?: string
          contact_email?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          created_at?: string
          entity_type?: string
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string | null
          state?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "government_entities_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      id_card_settings: {
        Row: {
          color_label: string
          color_light_bg: string
          color_primary: string
          color_secondary: string
          color_text_on_primary: string
          color_text_on_white: string
          created_at: string
          id: string
          layout_variant: string
          logo_position: string
          organization_id: string
          show_barcode: boolean
          show_signatures: boolean
          updated_at: string
          validity_months: number
        }
        ComputedFields: never
        Insert: {
          color_label?: string
          color_light_bg?: string
          color_primary?: string
          color_secondary?: string
          color_text_on_primary?: string
          color_text_on_white?: string
          created_at?: string
          id?: string
          layout_variant?: string
          logo_position?: string
          organization_id: string
          show_barcode?: boolean
          show_signatures?: boolean
          updated_at?: string
          validity_months?: number
        }
        Update: {
          color_label?: string
          color_light_bg?: string
          color_primary?: string
          color_secondary?: string
          color_text_on_primary?: string
          color_text_on_white?: string
          created_at?: string
          id?: string
          layout_variant?: string
          logo_position?: string
          organization_id?: string
          show_barcode?: boolean
          show_signatures?: boolean
          updated_at?: string
          validity_months?: number
        }
        Relationships: [
          {
            foreignKeyName: "id_card_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      land_information: {
        Row: {
          area_unit: string | null
          created_at: string
          cultivated_area: number | null
          economic_activity: string | null
          geographical_coordinates: string | null
          id: string
          land_owner_caf_cpf: string | null
          land_regularization_certificate: string | null
          location_area: string | null
          member_id: string
          organization_id: string | null
          possession_type: string | null
          productive_area: number | null
          property_location: string | null
          property_name: string | null
          property_registration_number: string | null
          property_sketch: string | null
          total_area: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area_unit?: string | null
          created_at?: string
          cultivated_area?: number | null
          economic_activity?: string | null
          geographical_coordinates?: string | null
          id?: string
          land_owner_caf_cpf?: string | null
          land_regularization_certificate?: string | null
          location_area?: string | null
          member_id: string
          organization_id?: string | null
          possession_type?: string | null
          productive_area?: number | null
          property_location?: string | null
          property_name?: string | null
          property_registration_number?: string | null
          property_sketch?: string | null
          total_area?: number | null
          updated_at?: string
        }
        Update: {
          area_unit?: string | null
          created_at?: string
          cultivated_area?: number | null
          economic_activity?: string | null
          geographical_coordinates?: string | null
          id?: string
          land_owner_caf_cpf?: string | null
          land_regularization_certificate?: string | null
          location_area?: string | null
          member_id?: string
          organization_id?: string | null
          possession_type?: string | null
          productive_area?: number | null
          property_location?: string | null
          property_name?: string | null
          property_registration_number?: string | null
          property_sketch?: string | null
          total_area?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "land_information_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "land_information_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_interacoes: {
        Row: {
          created_at: string
          created_by: string | null
          descricao: string
          id: string
          lead_id: string
          organization_id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          descricao: string
          id?: string
          lead_id: string
          organization_id: string
          tipo?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          descricao?: string
          id?: string
          lead_id?: string
          organization_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_interacoes_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "crm_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_interacoes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_mensagens_enviadas: {
        Row: {
          enviada_em: string | null
          id: string
          lead_id: string
          mensagem_texto: string | null
          organization_id: string
          texto_id: string | null
        }
        ComputedFields: never
        Insert: {
          enviada_em?: string | null
          id?: string
          lead_id: string
          mensagem_texto?: string | null
          organization_id: string
          texto_id?: string | null
        }
        Update: {
          enviada_em?: string | null
          id?: string
          lead_id?: string
          mensagem_texto?: string | null
          organization_id?: string
          texto_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_mensagens_enviadas_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "crm_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_mensagens_enviadas_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_mensagens_enviadas_texto_id_fkey"
            columns: ["texto_id"]
            isOneToOne: false
            referencedRelation: "textos_prospeccao"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_contracts: {
        Row: {
          contract_id: string
          generated_at: string
          government_entity_id: string
          id: string
          notes: string | null
          program_type: string
          status: string
          total_amount: number
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          generated_at?: string
          government_entity_id: string
          id?: string
          notes?: string | null
          program_type: string
          status?: string
          total_amount: number
        }
        Update: {
          contract_id?: string
          generated_at?: string
          government_entity_id?: string
          id?: string
          notes?: string | null
          program_type?: string
          status?: string
          total_amount?: number
        }
        Relationships: []
      }
      marketplace_offers: {
        Row: {
          created_at: string
          description: string | null
          featured: boolean
          id: string
          is_active: boolean
          max_quantity_per_entity: number | null
          production_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          featured?: boolean
          id?: string
          is_active?: boolean
          max_quantity_per_entity?: number | null
          production_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          featured?: boolean
          id?: string
          is_active?: boolean
          max_quantity_per_entity?: number | null
          production_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      member_cashflow_entries: {
        Row: {
          amount: number
          category: string | null
          created_at: string
          description: string | null
          entry_date: string
          id: string
          kind: string
          member_id: string
          organization_id: string
          product_type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          category?: string | null
          created_at?: string
          description?: string | null
          entry_date?: string
          id?: string
          kind: string
          member_id: string
          organization_id: string
          product_type?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: string | null
          created_at?: string
          description?: string | null
          entry_date?: string
          id?: string
          kind?: string
          member_id?: string
          organization_id?: string
          product_type?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      member_dependents: {
        Row: {
          birth_date: string | null
          cpf: string | null
          created_at: string
          id: string
          member_id: string
          name: string
          organization_id: string | null
          relationship: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          birth_date?: string | null
          cpf?: string | null
          created_at?: string
          id?: string
          member_id: string
          name: string
          organization_id?: string | null
          relationship?: string | null
          updated_at?: string
        }
        Update: {
          birth_date?: string | null
          cpf?: string | null
          created_at?: string
          id?: string
          member_id?: string
          name?: string
          organization_id?: string | null
          relationship?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_dependents_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_dependents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      member_documents: {
        Row: {
          document_name: string
          document_type: string
          file_path: string | null
          id: string
          member_id: string
          notes: string | null
          organization_id: string | null
          status: string
          uploaded_at: string
          uploaded_by_member: boolean
        }
        ComputedFields: never
        Insert: {
          document_name: string
          document_type: string
          file_path?: string | null
          id?: string
          member_id: string
          notes?: string | null
          organization_id?: string | null
          status?: string
          uploaded_at?: string
          uploaded_by_member?: boolean
        }
        Update: {
          document_name?: string
          document_type?: string
          file_path?: string | null
          id?: string
          member_id?: string
          notes?: string | null
          organization_id?: string | null
          status?: string
          uploaded_at?: string
          uploaded_by_member?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "member_documents_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_documents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      member_notifications: {
        Row: {
          body: string
          created_at: string
          data: NonNullable<Json>
          id: string
          link: string | null
          member_id: string
          organization_id: string
          read_at: string | null
          title: string
          type: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          link?: string | null
          member_id: string
          organization_id: string
          read_at?: string | null
          title: string
          type?: string
        }
        Update: {
          body?: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          link?: string | null
          member_id?: string
          organization_id?: string
          read_at?: string | null
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_notifications_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_notifications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      member_organizations: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          organization_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          organization_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          organization_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_organizations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      member_payment_discounts: {
        Row: {
          adhesion_id: string | null
          amount: number
          created_at: string
          created_by: string | null
          description: string
          id: string
          member_id: string
          member_payment_id: string
          organization_id: string
          quota_payment_id: string | null
          undone_at: string | null
          undone_by: string | null
        }
        Insert: {
          adhesion_id?: string | null
          amount: number
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          member_id: string
          member_payment_id: string
          organization_id: string
          quota_payment_id?: string | null
          undone_at?: string | null
          undone_by?: string | null
        }
        Update: {
          adhesion_id?: string | null
          amount?: number
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          member_id?: string
          member_payment_id?: string
          organization_id?: string
          quota_payment_id?: string | null
          undone_at?: string | null
          undone_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "member_payment_discounts_adhesion_id_fkey"
            columns: ["adhesion_id"]
            isOneToOne: false
            referencedRelation: "purchase_campaign_adhesions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_payment_discounts_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_payment_discounts_member_payment_id_fkey"
            columns: ["member_payment_id"]
            isOneToOne: false
            referencedRelation: "member_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_payment_discounts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_payment_discounts_quota_payment_id_fkey"
            columns: ["quota_payment_id"]
            isOneToOne: false
            referencedRelation: "cooperative_quota_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      member_payments: {
        Row: {
          base_value: number
          confirmed_payment_date: string | null
          cooperative_margin: number
          cooperative_margin_percentage: number
          created_at: string
          discount_total: number
          final_value: number
          id: string
          logistics_cost: number
          logistics_percentage: number
          member_id: string
          notes: string | null
          organization_id: string | null
          paid_value: number | null
          payment_proof_file_path: string | null
          predicted_payment_date: string
          production_id: string
          route_id: string
          status: string
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_value: number
          confirmed_payment_date?: string | null
          cooperative_margin: number
          cooperative_margin_percentage: number
          created_at?: string
          discount_total?: number
          final_value: number
          id?: string
          logistics_cost: number
          logistics_percentage: number
          member_id: string
          notes?: string | null
          organization_id?: string | null
          paid_value?: never
          payment_proof_file_path?: string | null
          predicted_payment_date: string
          production_id: string
          route_id: string
          status?: string
          unit_price: number
          updated_at?: string
        }
        Update: {
          base_value?: number
          confirmed_payment_date?: string | null
          cooperative_margin?: number
          cooperative_margin_percentage?: number
          created_at?: string
          discount_total?: number
          final_value?: number
          id?: string
          logistics_cost?: number
          logistics_percentage?: number
          member_id?: string
          notes?: string | null
          organization_id?: string | null
          paid_value?: never
          payment_proof_file_path?: string | null
          predicted_payment_date?: string
          production_id?: string
          route_id?: string
          status?: string
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_payments_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_payments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_payments_production_id_fkey"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "member_production"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_payments_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "delivery_routes"
            referencedColumns: ["id"]
          },
        ]
      }
      member_production: {
        Row: {
          acceptance_deadline: string | null
          available_until: string | null
          created_at: string
          dap_number: string | null
          government_program:
            | Database["public"]["Enums"]["government_program_type"]
            | null
          id: string
          is_organic: boolean | null
          member_id: string
          notes: string | null
          organic_certification: string | null
          organization_id: string | null
          paa_modality: Database["public"]["Enums"]["paa_modality"] | null
          pnae_priorities: Database["public"]["Enums"]["pnae_priority"][] | null
          product_type: string
          production_date: string
          quality_grade: string | null
          quantity: number
          status: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          acceptance_deadline?: string | null
          available_until?: string | null
          created_at?: string
          dap_number?: string | null
          government_program?:
            | Database["public"]["Enums"]["government_program_type"]
            | null
          id?: string
          is_organic?: boolean | null
          member_id: string
          notes?: string | null
          organic_certification?: string | null
          organization_id?: string | null
          paa_modality?: Database["public"]["Enums"]["paa_modality"] | null
          pnae_priorities?:
            | Database["public"]["Enums"]["pnae_priority"][]
            | null
          product_type: string
          production_date: string
          quality_grade?: string | null
          quantity: number
          status?: string
          unit?: string
        }
        Update: {
          acceptance_deadline?: string | null
          available_until?: string | null
          created_at?: string
          dap_number?: string | null
          government_program?:
            | Database["public"]["Enums"]["government_program_type"]
            | null
          id?: string
          is_organic?: boolean | null
          member_id?: string
          notes?: string | null
          organic_certification?: string | null
          organization_id?: string | null
          paa_modality?: Database["public"]["Enums"]["paa_modality"] | null
          pnae_priorities?:
            | Database["public"]["Enums"]["pnae_priority"][]
            | null
          product_type?: string
          production_date?: string
          quality_grade?: string | null
          quantity?: number
          status?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_production_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_production_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      member_production_plan: {
        Row: {
          created_at: string
          estimated_quantity: number
          id: string
          member_id: string
          month: number
          notes: string | null
          organization_id: string
          product_type: string
          unit: string | null
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estimated_quantity?: number
          id?: string
          member_id: string
          month: number
          notes?: string | null
          organization_id: string
          product_type: string
          unit?: string | null
          updated_at?: string
          year: number
        }
        Update: {
          created_at?: string
          estimated_quantity?: number
          id?: string
          member_id?: string
          month?: number
          notes?: string | null
          organization_id?: string
          product_type?: string
          unit?: string | null
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "member_production_plan_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_production_plan_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      member_profile_updates: {
        Row: {
          created_at: string
          id: string
          member_id: string
          organization_id: string
          payload: NonNullable<Json>
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          member_id: string
          organization_id: string
          payload?: NonNullable<Json>
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          member_id?: string
          organization_id?: string
          payload?: NonNullable<Json>
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_profile_updates_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      member_push_tokens: {
        Row: {
          created_at: string
          id: string
          last_seen_at: string
          member_id: string
          organization_id: string
          token: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_seen_at?: string
          member_id: string
          organization_id: string
          token: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          last_seen_at?: string
          member_id?: string
          organization_id?: string
          token?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "member_push_tokens_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_push_tokens_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      member_spouses: {
        Row: {
          birth_date: string | null
          cpf: string | null
          created_at: string
          id: string
          member_id: string
          mother_name: string | null
          name: string | null
          organization_id: string | null
          phone: string | null
          rg: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          birth_date?: string | null
          cpf?: string | null
          created_at?: string
          id?: string
          member_id: string
          mother_name?: string | null
          name?: string | null
          organization_id?: string | null
          phone?: string | null
          rg?: string | null
          updated_at?: string
        }
        Update: {
          birth_date?: string | null
          cpf?: string | null
          created_at?: string
          id?: string
          member_id?: string
          mother_name?: string | null
          name?: string | null
          organization_id?: string | null
          phone?: string | null
          rg?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_spouses_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: true
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_spouses_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          account_holder_name: string | null
          account_number: string | null
          account_type: string | null
          address: string | null
          app_last_login_at: string | null
          app_password_hash: string | null
          app_password_set_at: string | null
          bank_code: string | null
          bank_name: string | null
          birth_date: string | null
          branch: string | null
          caf_dap_number: string | null
          caf_valid_until: string | null
          city: string | null
          community_id: string | null
          cpf: string | null
          created_at: string
          email: string | null
          id: string
          is_member: boolean | null
          latitude: number | null
          longitude: number | null
          marital_status: string | null
          member_since: string | null
          member_type: string
          mother_name: string | null
          name: string
          neighborhood: string | null
          number: string | null
          organization_id: string | null
          organization_ref_id: string | null
          phone: string | null
          photo_url: string | null
          pix_key: string | null
          pix_key_type: string | null
          project_id: string | null
          registration_date: string
          registration_number: number | null
          rg: string | null
          signature_url: string | null
          state: string | null
          status: string
          street: string | null
          updated_at: string
          whatsapp: string
          work_regime: string | null
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          account_holder_name?: string | null
          account_number?: string | null
          account_type?: string | null
          address?: string | null
          app_last_login_at?: string | null
          app_password_hash?: string | null
          app_password_set_at?: string | null
          bank_code?: string | null
          bank_name?: string | null
          birth_date?: string | null
          branch?: string | null
          caf_dap_number?: string | null
          caf_valid_until?: string | null
          city?: string | null
          community_id?: string | null
          cpf?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_member?: boolean | null
          latitude?: number | null
          longitude?: number | null
          marital_status?: string | null
          member_since?: string | null
          member_type?: string
          mother_name?: string | null
          name: string
          neighborhood?: string | null
          number?: string | null
          organization_id?: string | null
          organization_ref_id?: string | null
          phone?: string | null
          photo_url?: string | null
          pix_key?: string | null
          pix_key_type?: string | null
          project_id?: string | null
          registration_date?: string
          registration_number?: number | null
          rg?: string | null
          signature_url?: string | null
          state?: string | null
          status?: string
          street?: string | null
          updated_at?: string
          whatsapp: string
          work_regime?: string | null
          zip_code?: string | null
        }
        Update: {
          account_holder_name?: string | null
          account_number?: string | null
          account_type?: string | null
          address?: string | null
          app_last_login_at?: string | null
          app_password_hash?: string | null
          app_password_set_at?: string | null
          bank_code?: string | null
          bank_name?: string | null
          birth_date?: string | null
          branch?: string | null
          caf_dap_number?: string | null
          caf_valid_until?: string | null
          city?: string | null
          community_id?: string | null
          cpf?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_member?: boolean | null
          latitude?: number | null
          longitude?: number | null
          marital_status?: string | null
          member_since?: string | null
          member_type?: string
          mother_name?: string | null
          name?: string
          neighborhood?: string | null
          number?: string | null
          organization_id?: string | null
          organization_ref_id?: string | null
          phone?: string | null
          photo_url?: string | null
          pix_key?: string | null
          pix_key_type?: string | null
          project_id?: string | null
          registration_date?: string
          registration_number?: number | null
          rg?: string | null
          signature_url?: string | null
          state?: string | null
          status?: string
          street?: string | null
          updated_at?: string
          whatsapp?: string
          work_regime?: string | null
          zip_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "members_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_organization_ref_id_fkey"
            columns: ["organization_ref_id"]
            isOneToOne: false
            referencedRelation: "member_organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      nfe_destinatarios: {
        Row: {
          agencia: string | null
          bairro: string | null
          banco: string | null
          cep: string | null
          codigo_municipio: string | null
          complemento: string | null
          conta: string | null
          created_at: string
          documento: string | null
          documento_tipo: string
          email: string | null
          id: string
          ie: string | null
          indicador_ie: string | null
          logradouro: string | null
          municipio: string | null
          nome: string
          numero: string | null
          observacoes: string | null
          organization_id: string
          responsavel: string | null
          telefone: string | null
          tipo: string | null
          uf: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agencia?: string | null
          bairro?: string | null
          banco?: string | null
          cep?: string | null
          codigo_municipio?: string | null
          complemento?: string | null
          conta?: string | null
          created_at?: string
          documento?: string | null
          documento_tipo?: string
          email?: string | null
          id?: string
          ie?: string | null
          indicador_ie?: string | null
          logradouro?: string | null
          municipio?: string | null
          nome: string
          numero?: string | null
          observacoes?: string | null
          organization_id: string
          responsavel?: string | null
          telefone?: string | null
          tipo?: string | null
          uf?: string | null
          updated_at?: string
        }
        Update: {
          agencia?: string | null
          bairro?: string | null
          banco?: string | null
          cep?: string | null
          codigo_municipio?: string | null
          complemento?: string | null
          conta?: string | null
          created_at?: string
          documento?: string | null
          documento_tipo?: string
          email?: string | null
          id?: string
          ie?: string | null
          indicador_ie?: string | null
          logradouro?: string | null
          municipio?: string | null
          nome?: string
          numero?: string | null
          observacoes?: string | null
          organization_id?: string
          responsavel?: string | null
          telefone?: string | null
          tipo?: string | null
          uf?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nfe_destinatarios_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      nfe_document_items: {
        Row: {
          cfop: string
          codigo: string
          created_at: string
          descricao: string
          id: string
          impostos: NonNullable<Json>
          ncm: string
          nfe_document_id: string
          product_id: string | null
          quantidade: number
          store_product_id: string | null
          unidade: string
          updated_at: string
          valor_total: number
          valor_unitario: number
        }
        ComputedFields: never
        Insert: {
          cfop?: string
          codigo: string
          created_at?: string
          descricao: string
          id?: string
          impostos?: NonNullable<Json>
          ncm?: string
          nfe_document_id: string
          product_id?: string | null
          quantidade?: number
          store_product_id?: string | null
          unidade?: string
          updated_at?: string
          valor_total?: number
          valor_unitario?: number
        }
        Update: {
          cfop?: string
          codigo?: string
          created_at?: string
          descricao?: string
          id?: string
          impostos?: NonNullable<Json>
          ncm?: string
          nfe_document_id?: string
          product_id?: string | null
          quantidade?: number
          store_product_id?: string | null
          unidade?: string
          updated_at?: string
          valor_total?: number
          valor_unitario?: number
        }
        Relationships: [
          {
            foreignKeyName: "nfe_document_items_nfe_document_id_fkey"
            columns: ["nfe_document_id"]
            isOneToOne: false
            referencedRelation: "nfe_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfe_document_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfe_document_items_store_product_id_fkey"
            columns: ["store_product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
        ]
      }
      nfe_documents: {
        Row: {
          ambiente_fiscal: string | null
          cancelamento_protocolo: string | null
          cancellation_reason: string | null
          chave_acesso: string | null
          cofins_total: number | null
          correcao_enviada_em: string | null
          correcao_texto: string | null
          created_at: string
          created_by: string | null
          cstat: string | null
          danfe_url: string | null
          data_emissao: string
          data_saida: string | null
          destinatario: NonNullable<Json>
          finalidade: Database["public"]["Enums"]["nfe_purpose"]
          icms_total: number | null
          id: string
          ipi_total: number | null
          modelo: number
          natureza_operacao: string
          numero: number | null
          observacoes_fiscais: string | null
          organization_id: string
          pdf_url: string | null
          pis_total: number | null
          protocolo: string | null
          provider: string
          provider_invoice_id: string | null
          provider_request_id: string | null
          provider_response: Json | null
          serie: string
          source_id: string | null
          source_type: Database["public"]["Enums"]["nfe_source_type"] | null
          status: Database["public"]["Enums"]["nfe_status"]
          tipo_documento_fiscal: string
          tipo_operacao: Database["public"]["Enums"]["nfe_operation_type"]
          total_value: number
          updated_at: string
          xml_url: string | null
          xmotivo: string | null
        }
        ComputedFields: never
        Insert: {
          ambiente_fiscal?: string | null
          cancelamento_protocolo?: string | null
          cancellation_reason?: string | null
          chave_acesso?: string | null
          cofins_total?: number | null
          correcao_enviada_em?: string | null
          correcao_texto?: string | null
          created_at?: string
          created_by?: string | null
          cstat?: string | null
          danfe_url?: string | null
          data_emissao?: string
          data_saida?: string | null
          destinatario?: NonNullable<Json>
          finalidade?: Database["public"]["Enums"]["nfe_purpose"]
          icms_total?: number | null
          id?: string
          ipi_total?: number | null
          modelo?: number
          natureza_operacao?: string
          numero?: number | null
          observacoes_fiscais?: string | null
          organization_id: string
          pdf_url?: string | null
          pis_total?: number | null
          protocolo?: string | null
          provider?: string
          provider_invoice_id?: string | null
          provider_request_id?: string | null
          provider_response?: Json | null
          serie?: string
          source_id?: string | null
          source_type?: Database["public"]["Enums"]["nfe_source_type"] | null
          status?: Database["public"]["Enums"]["nfe_status"]
          tipo_documento_fiscal?: string
          tipo_operacao?: Database["public"]["Enums"]["nfe_operation_type"]
          total_value?: number
          updated_at?: string
          xml_url?: string | null
          xmotivo?: string | null
        }
        Update: {
          ambiente_fiscal?: string | null
          cancelamento_protocolo?: string | null
          cancellation_reason?: string | null
          chave_acesso?: string | null
          cofins_total?: number | null
          correcao_enviada_em?: string | null
          correcao_texto?: string | null
          created_at?: string
          created_by?: string | null
          cstat?: string | null
          danfe_url?: string | null
          data_emissao?: string
          data_saida?: string | null
          destinatario?: NonNullable<Json>
          finalidade?: Database["public"]["Enums"]["nfe_purpose"]
          icms_total?: number | null
          id?: string
          ipi_total?: number | null
          modelo?: number
          natureza_operacao?: string
          numero?: number | null
          observacoes_fiscais?: string | null
          organization_id?: string
          pdf_url?: string | null
          pis_total?: number | null
          protocolo?: string | null
          provider?: string
          provider_invoice_id?: string | null
          provider_request_id?: string | null
          provider_response?: Json | null
          serie?: string
          source_id?: string | null
          source_type?: Database["public"]["Enums"]["nfe_source_type"] | null
          status?: Database["public"]["Enums"]["nfe_status"]
          tipo_documento_fiscal?: string
          tipo_operacao?: Database["public"]["Enums"]["nfe_operation_type"]
          total_value?: number
          updated_at?: string
          xml_url?: string | null
          xmotivo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nfe_documents_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "nfe_documents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      nfe_webhook_logs: {
        Row: {
          event_type: string
          id: string
          organization_id: string | null
          payload: NonNullable<Json>
          processed_at: string
          provider: string
        }
        ComputedFields: never
        Insert: {
          event_type: string
          id?: string
          organization_id?: string | null
          payload?: NonNullable<Json>
          processed_at?: string
          provider: string
        }
        Update: {
          event_type?: string
          id?: string
          organization_id?: string | null
          payload?: NonNullable<Json>
          processed_at?: string
          provider?: string
        }
        Relationships: [
          {
            foreignKeyName: "nfe_webhook_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_campaigns: {
        Row: {
          audience: string
          audience_filter: NonNullable<Json>
          audience_label: string | null
          body: string
          channels: string[]
          created_at: string
          created_by: string | null
          id: string
          link: string | null
          organization_id: string
          recipients: string[]
          sent_count: number
          title: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          audience_filter?: NonNullable<Json>
          audience_label?: string | null
          body: string
          channels?: string[]
          created_at?: string
          created_by?: string | null
          id?: string
          link?: string | null
          organization_id: string
          recipients?: string[]
          sent_count?: number
          title: string
        }
        Update: {
          audience?: string
          audience_filter?: NonNullable<Json>
          audience_label?: string | null
          body?: string
          channels?: string[]
          created_at?: string
          created_by?: string | null
          id?: string
          link?: string | null
          organization_id?: string
          recipients?: string[]
          sent_count?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_campaigns_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_whatsapp: {
        Row: {
          campaign_id: string
          error: string | null
          member_id: string
          organization_id: string
          phone: string
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          error?: string | null
          member_id: string
          organization_id: string
          phone: string
          sent_at?: string | null
          status?: string
        }
        Update: {
          campaign_id?: string
          error?: string | null
          member_id?: string
          organization_id?: string
          phone?: string
          sent_at?: string | null
          status?: string
        }
        Relationships: []
      }
      organization_api_limits: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          monthly_limit: number | null
          organization_id: string
          service: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          monthly_limit?: number | null
          organization_id: string
          service: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          monthly_limit?: number | null
          organization_id?: string
          service?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_api_limits_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_nfe_configs: {
        Row: {
          aliquota_cbs: number | null
          aliquota_ibs_estadual: number | null
          aliquota_ibs_municipal: number | null
          ambiente: string
          ambiente_provedor: string | null
          ambiente_provedor_verificado_em: string | null
          bairro: string | null
          cclasstrib_padrao: string | null
          cep: string | null
          certificado_base64: string | null
          certificado_senha: string | null
          cfop_padrao: string
          cnpj: string
          created_at: string
          crt: string
          csosn_padrao: string | null
          cst_ibscbs_padrao: string | null
          cst_padrao: string | null
          endereco: string | null
          ie: string | null
          municipio: string | null
          nfce_csc_id: string | null
          nfce_csc_token: string | null
          nfse_aliquota_iss: number
          nfse_codigo_municipal: string | null
          nfse_codigo_servico: string | null
          nfse_iss_retido: boolean
          nome_fantasia: string | null
          numero: string | null
          organization_id: string
          provider: string
          provider_config: Json | null
          proximo_numero_nfce: number | null
          proximo_numero_nfe: number | null
          proximo_numero_nfe_homologacao: number | null
          razao_social: string
          sequencia_nfce_bloqueada: boolean
          sequencia_nfce_chave_conflitante: string | null
          sequencia_nfce_motivo: string | null
          sequencia_nfce_numero_observado: number | null
          sequencia_nfce_observada_em: string | null
          sequencia_nfce_serie_observada: string | null
          sequencia_nfe_bloqueada: boolean
          sequencia_nfe_chave_conflitante: string | null
          sequencia_nfe_desbloqueada_em: string | null
          sequencia_nfe_desbloqueada_por: string | null
          sequencia_nfe_motivo: string | null
          sequencia_nfe_numero_observado: number | null
          sequencia_nfe_observada_em: string | null
          sequencia_nfe_proximo_numero_confirmado: number | null
          sequencia_nfe_serie_confirmada: string | null
          sequencia_nfe_serie_observada: string | null
          sequencia_nfe_verificada_em: string | null
          serie: string
          serie_nfce: string
          uf: string | null
          ultima_nfe_numero: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aliquota_cbs?: number | null
          aliquota_ibs_estadual?: number | null
          aliquota_ibs_municipal?: number | null
          ambiente?: string
          ambiente_provedor?: string | null
          ambiente_provedor_verificado_em?: string | null
          bairro?: string | null
          cclasstrib_padrao?: string | null
          cep?: string | null
          certificado_base64?: string | null
          certificado_senha?: string | null
          cfop_padrao?: string
          cnpj: string
          created_at?: string
          crt?: string
          csosn_padrao?: string | null
          cst_ibscbs_padrao?: string | null
          cst_padrao?: string | null
          endereco?: string | null
          ie?: string | null
          municipio?: string | null
          nfce_csc_id?: string | null
          nfce_csc_token?: string | null
          nfse_aliquota_iss?: number
          nfse_codigo_municipal?: string | null
          nfse_codigo_servico?: string | null
          nfse_iss_retido?: boolean
          nome_fantasia?: string | null
          numero?: string | null
          organization_id: string
          provider?: string
          provider_config?: Json | null
          proximo_numero_nfce?: number | null
          proximo_numero_nfe?: number | null
          proximo_numero_nfe_homologacao?: number | null
          razao_social: string
          sequencia_nfce_bloqueada?: boolean
          sequencia_nfce_chave_conflitante?: string | null
          sequencia_nfce_motivo?: string | null
          sequencia_nfce_numero_observado?: number | null
          sequencia_nfce_observada_em?: string | null
          sequencia_nfce_serie_observada?: string | null
          sequencia_nfe_bloqueada?: boolean
          sequencia_nfe_chave_conflitante?: string | null
          sequencia_nfe_desbloqueada_em?: string | null
          sequencia_nfe_desbloqueada_por?: string | null
          sequencia_nfe_motivo?: string | null
          sequencia_nfe_numero_observado?: number | null
          sequencia_nfe_observada_em?: string | null
          sequencia_nfe_proximo_numero_confirmado?: number | null
          sequencia_nfe_serie_confirmada?: string | null
          sequencia_nfe_serie_observada?: string | null
          sequencia_nfe_verificada_em?: string | null
          serie?: string
          serie_nfce?: string
          uf?: string | null
          ultima_nfe_numero?: number | null
          updated_at?: string
        }
        Update: {
          aliquota_cbs?: number | null
          aliquota_ibs_estadual?: number | null
          aliquota_ibs_municipal?: number | null
          ambiente?: string
          ambiente_provedor?: string | null
          ambiente_provedor_verificado_em?: string | null
          bairro?: string | null
          cclasstrib_padrao?: string | null
          cep?: string | null
          certificado_base64?: string | null
          certificado_senha?: string | null
          cfop_padrao?: string
          cnpj?: string
          created_at?: string
          crt?: string
          csosn_padrao?: string | null
          cst_ibscbs_padrao?: string | null
          cst_padrao?: string | null
          endereco?: string | null
          ie?: string | null
          municipio?: string | null
          nfce_csc_id?: string | null
          nfce_csc_token?: string | null
          nfse_aliquota_iss?: number
          nfse_codigo_municipal?: string | null
          nfse_codigo_servico?: string | null
          nfse_iss_retido?: boolean
          nome_fantasia?: string | null
          numero?: string | null
          organization_id?: string
          provider?: string
          provider_config?: Json | null
          proximo_numero_nfce?: number | null
          proximo_numero_nfe?: number | null
          proximo_numero_nfe_homologacao?: number | null
          razao_social?: string
          sequencia_nfce_bloqueada?: boolean
          sequencia_nfce_chave_conflitante?: string | null
          sequencia_nfce_motivo?: string | null
          sequencia_nfce_numero_observado?: number | null
          sequencia_nfce_observada_em?: string | null
          sequencia_nfce_serie_observada?: string | null
          sequencia_nfe_bloqueada?: boolean
          sequencia_nfe_chave_conflitante?: string | null
          sequencia_nfe_desbloqueada_em?: string | null
          sequencia_nfe_desbloqueada_por?: string | null
          sequencia_nfe_motivo?: string | null
          sequencia_nfe_numero_observado?: number | null
          sequencia_nfe_observada_em?: string | null
          sequencia_nfe_proximo_numero_confirmado?: number | null
          sequencia_nfe_serie_confirmada?: string | null
          sequencia_nfe_serie_observada?: string | null
          sequencia_nfe_verificada_em?: string | null
          serie?: string
          serie_nfce?: string
          uf?: string | null
          ultima_nfe_numero?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_nfe_configs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          address: string | null
          address_complement: string | null
          address_number: string | null
          app_display_name: string | null
          app_features: Json
          app_primary_color: string | null
          app_welcome_message: string | null
          bank_account: string | null
          bank_branch: string | null
          bank_name: string | null
          city: string | null
          cnpj: string | null
          cooperative_fee_percentage: number
          created_at: string | null
          email: string | null
          global_quota_value: number | null
          id: string
          is_active: boolean | null
          legal_rep_cpf: string | null
          legal_rep_name: string | null
          logo_url: string | null
          member_quota_installments: number
          member_quota_value: number | null
          name: string
          neighborhood: string | null
          org_type: Database["public"]["Enums"]["org_type"]
          phone: string | null
          settings: Json | null
          slug: string
          state: string | null
          updated_at: string | null
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          address_complement?: string | null
          address_number?: string | null
          app_display_name?: string | null
          app_features?: Json
          app_primary_color?: string | null
          app_welcome_message?: string | null
          bank_account?: string | null
          bank_branch?: string | null
          bank_name?: string | null
          city?: string | null
          cnpj?: string | null
          cooperative_fee_percentage?: number
          created_at?: string | null
          email?: string | null
          global_quota_value?: number | null
          id?: string
          is_active?: boolean | null
          legal_rep_cpf?: string | null
          legal_rep_name?: string | null
          logo_url?: string | null
          member_quota_installments?: number
          member_quota_value?: number | null
          name: string
          neighborhood?: string | null
          org_type?: Database["public"]["Enums"]["org_type"]
          phone?: string | null
          settings?: Json | null
          slug: string
          state?: string | null
          updated_at?: string | null
          zip_code?: string | null
        }
        Update: {
          address?: string | null
          address_complement?: string | null
          address_number?: string | null
          app_display_name?: string | null
          app_features?: Json
          app_primary_color?: string | null
          app_welcome_message?: string | null
          bank_account?: string | null
          bank_branch?: string | null
          bank_name?: string | null
          city?: string | null
          cnpj?: string | null
          cooperative_fee_percentage?: number
          created_at?: string | null
          email?: string | null
          global_quota_value?: number | null
          id?: string
          is_active?: boolean | null
          legal_rep_cpf?: string | null
          legal_rep_name?: string | null
          logo_url?: string | null
          member_quota_installments?: number
          member_quota_value?: number | null
          name?: string
          neighborhood?: string | null
          org_type?: Database["public"]["Enums"]["org_type"]
          phone?: string | null
          settings?: Json | null
          slug?: string
          state?: string | null
          updated_at?: string | null
          zip_code?: string | null
        }
        Relationships: []
      }
      paa_contracts: {
        Row: {
          contract_number: string
          contract_type: string | null
          contract_value: number
          created_at: string
          expected_pickup_date: string
          id: string
          message_to_producer: string | null
          organization_id: string | null
          production_id: string
          status: string
          updated_at: string
          value_per_kg: number | null
          whatsapp_message_sent: boolean | null
        }
        ComputedFields: never
        Insert: {
          contract_number: string
          contract_type?: string | null
          contract_value: number
          created_at?: string
          expected_pickup_date: string
          id?: string
          message_to_producer?: string | null
          organization_id?: string | null
          production_id: string
          status?: string
          updated_at?: string
          value_per_kg?: number | null
          whatsapp_message_sent?: boolean | null
        }
        Update: {
          contract_number?: string
          contract_type?: string | null
          contract_value?: number
          created_at?: string
          expected_pickup_date?: string
          id?: string
          message_to_producer?: string | null
          organization_id?: string | null
          production_id?: string
          status?: string
          updated_at?: string
          value_per_kg?: number | null
          whatsapp_message_sent?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "paa_contracts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paa_contracts_production_id_fkey"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "member_production"
            referencedColumns: ["id"]
          },
        ]
      }
      pedidos_catalogo: {
        Row: {
          cliente_nome: string
          cliente_telefone: string
          created_at: string
          endereco: Json | null
          frete_gratis: boolean
          id: string
          itens: NonNullable<Json>
          observacoes: string | null
          organization_id: string
          status: string
          subtotal: number
          total: number
          updated_at: string
          valor_frete: number
        }
        ComputedFields: never
        Insert: {
          cliente_nome: string
          cliente_telefone: string
          created_at?: string
          endereco?: Json | null
          frete_gratis?: boolean
          id?: string
          itens?: NonNullable<Json>
          observacoes?: string | null
          organization_id: string
          status?: string
          subtotal?: number
          total?: number
          updated_at?: string
          valor_frete?: number
        }
        Update: {
          cliente_nome?: string
          cliente_telefone?: string
          created_at?: string
          endereco?: Json | null
          frete_gratis?: boolean
          id?: string
          itens?: NonNullable<Json>
          observacoes?: string | null
          organization_id?: string
          status?: string
          subtotal?: number
          total?: number
          updated_at?: string
          valor_frete?: number
        }
        Relationships: [
          {
            foreignKeyName: "pedidos_catalogo_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      pedidos_whatsapp: {
        Row: {
          cliente_nome: string | null
          cliente_telefone: string
          created_at: string | null
          endereco: string | null
          id: string
          itens: Json | null
          observacoes: string | null
          organization_id: string
          origem: string | null
          status: string | null
          total: number | null
        }
        ComputedFields: never
        Insert: {
          cliente_nome?: string | null
          cliente_telefone: string
          created_at?: string | null
          endereco?: string | null
          id?: string
          itens?: Json | null
          observacoes?: string | null
          organization_id: string
          origem?: string | null
          status?: string | null
          total?: number | null
        }
        Update: {
          cliente_nome?: string | null
          cliente_telefone?: string
          created_at?: string | null
          endereco?: string | null
          id?: string
          itens?: Json | null
          observacoes?: string | null
          organization_id?: string
          origem?: string | null
          status?: string | null
          total?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pedidos_whatsapp_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_configuracoes: {
        Row: {
          chave: string
          created_at: string
          descricao: string | null
          id: string
          updated_at: string
          valor: string
        }
        ComputedFields: never
        Insert: {
          chave: string
          created_at?: string
          descricao?: string | null
          id?: string
          updated_at?: string
          valor: string
        }
        Update: {
          chave?: string
          created_at?: string
          descricao?: string | null
          id?: string
          updated_at?: string
          valor?: string
        }
        Relationships: []
      }
      pnae_contratos: {
        Row: {
          assinado_cooperativa_em: string | null
          assinado_cooperativa_por: string | null
          assinado_prefeitura_em: string | null
          assinado_prefeitura_por: string | null
          cooperativa_id: string
          created_at: string
          documento_path: string | null
          edital_id: string
          id: string
          numero_contrato: string | null
          objeto: string | null
          observacoes: string | null
          proposta_id: string
          status: string
          total_contratado: number
          total_entregue: number
          updated_at: string
          vigencia_fim: string | null
          vigencia_inicio: string | null
        }
        ComputedFields: never
        Insert: {
          assinado_cooperativa_em?: string | null
          assinado_cooperativa_por?: string | null
          assinado_prefeitura_em?: string | null
          assinado_prefeitura_por?: string | null
          cooperativa_id: string
          created_at?: string
          documento_path?: string | null
          edital_id: string
          id?: string
          numero_contrato?: string | null
          objeto?: string | null
          observacoes?: string | null
          proposta_id: string
          status?: string
          total_contratado?: number
          total_entregue?: number
          updated_at?: string
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Update: {
          assinado_cooperativa_em?: string | null
          assinado_cooperativa_por?: string | null
          assinado_prefeitura_em?: string | null
          assinado_prefeitura_por?: string | null
          cooperativa_id?: string
          created_at?: string
          documento_path?: string | null
          edital_id?: string
          id?: string
          numero_contrato?: string | null
          objeto?: string | null
          observacoes?: string | null
          proposta_id?: string
          status?: string
          total_contratado?: number
          total_entregue?: number
          updated_at?: string
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pnae_contratos_cooperativa_id_fkey"
            columns: ["cooperativa_id"]
            isOneToOne: false
            referencedRelation: "pnae_cooperativas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pnae_contratos_edital_id_fkey"
            columns: ["edital_id"]
            isOneToOne: false
            referencedRelation: "pnae_editais"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pnae_contratos_proposta_id_fkey"
            columns: ["proposta_id"]
            isOneToOne: false
            referencedRelation: "pnae_propostas"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_cooperativa_prefeitura: {
        Row: {
          cooperativa_id: string
          created_at: string
          id: string
          prefeitura_id: string
          vinculado_por: string | null
        }
        ComputedFields: never
        Insert: {
          cooperativa_id: string
          created_at?: string
          id?: string
          prefeitura_id: string
          vinculado_por?: string | null
        }
        Update: {
          cooperativa_id?: string
          created_at?: string
          id?: string
          prefeitura_id?: string
          vinculado_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pnae_cooperativa_prefeitura_cooperativa_id_fkey"
            columns: ["cooperativa_id"]
            isOneToOne: false
            referencedRelation: "pnae_cooperativas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pnae_cooperativa_prefeitura_prefeitura_id_fkey"
            columns: ["prefeitura_id"]
            isOneToOne: false
            referencedRelation: "pnae_prefeituras"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_cooperativas: {
        Row: {
          cidade: string | null
          cnpj: string
          created_at: string
          data_limite_pendencia: string | null
          email: string | null
          endereco: string | null
          estado: string | null
          id: string
          latitude: number | null
          longitude: number | null
          nome: string
          observacao_rejeicao: string | null
          organization_id: string
          prefeitura_id: string | null
          responsavel: string | null
          status_homologacao: string
          telefone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cidade?: string | null
          cnpj: string
          created_at?: string
          data_limite_pendencia?: string | null
          email?: string | null
          endereco?: string | null
          estado?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          nome: string
          observacao_rejeicao?: string | null
          organization_id: string
          prefeitura_id?: string | null
          responsavel?: string | null
          status_homologacao?: string
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          cidade?: string | null
          cnpj?: string
          created_at?: string
          data_limite_pendencia?: string | null
          email?: string | null
          endereco?: string | null
          estado?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          nome?: string
          observacao_rejeicao?: string | null
          organization_id?: string
          prefeitura_id?: string | null
          responsavel?: string | null
          status_homologacao?: string
          telefone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pnae_cooperativas_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pnae_cooperativas_prefeitura_id_fkey"
            columns: ["prefeitura_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_documentos: {
        Row: {
          cooperativa_id: string
          created_at: string
          file_path: string
          id: string
          nome_arquivo: string
          observacao: string | null
          solicitado_por: string | null
          status: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cooperativa_id: string
          created_at?: string
          file_path: string
          id?: string
          nome_arquivo: string
          observacao?: string | null
          solicitado_por?: string | null
          status?: string
          tipo: string
          updated_at?: string
        }
        Update: {
          cooperativa_id?: string
          created_at?: string
          file_path?: string
          id?: string
          nome_arquivo?: string
          observacao?: string | null
          solicitado_por?: string | null
          status?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pnae_documentos_cooperativa_id_fkey"
            columns: ["cooperativa_id"]
            isOneToOne: false
            referencedRelation: "pnae_cooperativas"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_editais: {
        Row: {
          created_at: string
          data_abertura: string
          data_fechamento: string
          descricao: string | null
          id: string
          numero_edital: string | null
          organization_id: string
          prefeitura_id: string | null
          status: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_abertura: string
          data_fechamento: string
          descricao?: string | null
          id?: string
          numero_edital?: string | null
          organization_id: string
          prefeitura_id?: string | null
          status?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          data_abertura?: string
          data_fechamento?: string
          descricao?: string | null
          id?: string
          numero_edital?: string | null
          organization_id?: string
          prefeitura_id?: string | null
          status?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pnae_editais_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_edital_itens: {
        Row: {
          created_at: string
          edital_id: string
          especificacao: string | null
          id: string
          nome_produto: string
          preco_teto: number
          quantidade: number
          unidade: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edital_id: string
          especificacao?: string | null
          id?: string
          nome_produto: string
          preco_teto: number
          quantidade: number
          unidade?: string
        }
        Update: {
          created_at?: string
          edital_id?: string
          especificacao?: string | null
          id?: string
          nome_produto?: string
          preco_teto?: number
          quantidade?: number
          unidade?: string
        }
        Relationships: [
          {
            foreignKeyName: "pnae_edital_itens_edital_id_fkey"
            columns: ["edital_id"]
            isOneToOne: false
            referencedRelation: "pnae_editais"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_entrega_itens: {
        Row: {
          contrato_id: string
          created_at: string | null
          data_efetiva: string | null
          data_prevista: string
          id: string
          observacao: string | null
          ponto_entrega_id: string
          proposta_item_id: string | null
          quantidade: number
          quantidade_recebida: number | null
          registrado_por: string | null
          status: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          contrato_id: string
          created_at?: string | null
          data_efetiva?: string | null
          data_prevista: string
          id?: string
          observacao?: string | null
          ponto_entrega_id: string
          proposta_item_id?: string | null
          quantidade: number
          quantidade_recebida?: number | null
          registrado_por?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          contrato_id?: string
          created_at?: string | null
          data_efetiva?: string | null
          data_prevista?: string
          id?: string
          observacao?: string | null
          ponto_entrega_id?: string
          proposta_item_id?: string | null
          quantidade?: number
          quantidade_recebida?: number | null
          registrado_por?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pnae_entrega_itens_contrato_id_fkey"
            columns: ["contrato_id"]
            isOneToOne: false
            referencedRelation: "pnae_contratos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pnae_entrega_itens_ponto_entrega_id_fkey"
            columns: ["ponto_entrega_id"]
            isOneToOne: false
            referencedRelation: "pnae_pontos_entrega"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pnae_entrega_itens_proposta_item_id_fkey"
            columns: ["proposta_item_id"]
            isOneToOne: false
            referencedRelation: "pnae_proposta_itens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pnae_entrega_itens_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "pnae_ponto_usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_entregas: {
        Row: {
          contrato_id: string
          created_at: string
          data_entrega: string
          guia_file_path: string | null
          id: string
          observacao: string | null
          quantidade: number
        }
        ComputedFields: never
        Insert: {
          contrato_id: string
          created_at?: string
          data_entrega: string
          guia_file_path?: string | null
          id?: string
          observacao?: string | null
          quantidade: number
        }
        Update: {
          contrato_id?: string
          created_at?: string
          data_entrega?: string
          guia_file_path?: string | null
          id?: string
          observacao?: string | null
          quantidade?: number
        }
        Relationships: [
          {
            foreignKeyName: "pnae_entregas_contrato_id_fkey"
            columns: ["contrato_id"]
            isOneToOne: false
            referencedRelation: "pnae_contratos"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_estoque_marketplace: {
        Row: {
          cooperativa_id: string
          created_at: string
          id: string
          preco_sugerido: number | null
          produto: string
          quantidade_disponivel: number
          unidade: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cooperativa_id: string
          created_at?: string
          id?: string
          preco_sugerido?: number | null
          produto: string
          quantidade_disponivel?: number
          unidade?: string
          updated_at?: string
        }
        Update: {
          cooperativa_id?: string
          created_at?: string
          id?: string
          preco_sugerido?: number | null
          produto?: string
          quantidade_disponivel?: number
          unidade?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pnae_estoque_marketplace_cooperativa_id_fkey"
            columns: ["cooperativa_id"]
            isOneToOne: false
            referencedRelation: "pnae_cooperativas"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_homologacao_mensagens: {
        Row: {
          autor_nome: string
          autor_tipo: string
          cooperativa_id: string
          created_at: string
          id: string
          mensagem: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          autor_nome: string
          autor_tipo: string
          cooperativa_id: string
          created_at?: string
          id?: string
          mensagem: string
          tipo?: string
        }
        Update: {
          autor_nome?: string
          autor_tipo?: string
          cooperativa_id?: string
          created_at?: string
          id?: string
          mensagem?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "pnae_homologacao_mensagens_cooperativa_id_fkey"
            columns: ["cooperativa_id"]
            isOneToOne: false
            referencedRelation: "pnae_cooperativas"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_hub_alertas: {
        Row: {
          cooperativa_id: string
          created_at: string
          id: string
          lido: boolean
          mensagem: string | null
          referencia_id: string | null
          tipo: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          cooperativa_id: string
          created_at?: string
          id?: string
          lido?: boolean
          mensagem?: string | null
          referencia_id?: string | null
          tipo?: string
          titulo: string
        }
        Update: {
          cooperativa_id?: string
          created_at?: string
          id?: string
          lido?: boolean
          mensagem?: string | null
          referencia_id?: string | null
          tipo?: string
          titulo?: string
        }
        Relationships: []
      }
      pnae_lista_produtos: {
        Row: {
          categoria: string | null
          created_at: string | null
          id: string
          is_active: boolean | null
          nome_produto: string
          observacoes: string | null
          periodicidade: string | null
          prefeitura_id: string
          quantidade_estimada: number | null
          unidade: string | null
        }
        ComputedFields: never
        Insert: {
          categoria?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          nome_produto: string
          observacoes?: string | null
          periodicidade?: string | null
          prefeitura_id: string
          quantidade_estimada?: number | null
          unidade?: string | null
        }
        Update: {
          categoria?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          nome_produto?: string
          observacoes?: string | null
          periodicidade?: string | null
          prefeitura_id?: string
          quantidade_estimada?: number | null
          unidade?: string | null
        }
        Relationships: []
      }
      pnae_matriculas: {
        Row: {
          ano_referencia: number
          created_at: string
          id: string
          modalidade: Database["public"]["Enums"]["pnae_modalidade_ensino"]
          prefeitura_id: string
          quantidade_alunos: number
          updated_at: string
          valor_per_capita: number
        }
        ComputedFields: never
        Insert: {
          ano_referencia?: number
          created_at?: string
          id?: string
          modalidade: Database["public"]["Enums"]["pnae_modalidade_ensino"]
          prefeitura_id: string
          quantidade_alunos?: number
          updated_at?: string
          valor_per_capita?: number
        }
        Update: {
          ano_referencia?: number
          created_at?: string
          id?: string
          modalidade?: Database["public"]["Enums"]["pnae_modalidade_ensino"]
          prefeitura_id?: string
          quantidade_alunos?: number
          updated_at?: string
          valor_per_capita?: number
        }
        Relationships: [
          {
            foreignKeyName: "pnae_matriculas_prefeitura_id_fkey"
            columns: ["prefeitura_id"]
            isOneToOne: false
            referencedRelation: "pnae_prefeituras"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_ponto_usuarios: {
        Row: {
          created_at: string | null
          email: string
          id: string
          is_active: boolean | null
          nome: string
          ponto_entrega_id: string
          prefeitura_id: string
          senha: string
          tipo: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          email: string
          id?: string
          is_active?: boolean | null
          nome: string
          ponto_entrega_id: string
          prefeitura_id: string
          senha: string
          tipo?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string
          id?: string
          is_active?: boolean | null
          nome?: string
          ponto_entrega_id?: string
          prefeitura_id?: string
          senha?: string
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pnae_ponto_usuarios_ponto_entrega_id_fkey"
            columns: ["ponto_entrega_id"]
            isOneToOne: false
            referencedRelation: "pnae_pontos_entrega"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pnae_ponto_usuarios_prefeitura_id_fkey"
            columns: ["prefeitura_id"]
            isOneToOne: false
            referencedRelation: "pnae_prefeituras"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_pontos_entrega: {
        Row: {
          created_at: string | null
          endereco: string | null
          id: string
          is_active: boolean | null
          nome: string
          prefeitura_id: string
          responsavel_nome: string | null
          telefone: string | null
          tipo: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          endereco?: string | null
          id?: string
          is_active?: boolean | null
          nome: string
          prefeitura_id: string
          responsavel_nome?: string | null
          telefone?: string | null
          tipo?: string | null
        }
        Update: {
          created_at?: string | null
          endereco?: string | null
          id?: string
          is_active?: boolean | null
          nome?: string
          prefeitura_id?: string
          responsavel_nome?: string | null
          telefone?: string | null
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pnae_pontos_entrega_prefeitura_id_fkey"
            columns: ["prefeitura_id"]
            isOneToOne: false
            referencedRelation: "pnae_prefeituras"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_prefeituras: {
        Row: {
          cidade: string | null
          cnpj: string
          created_at: string
          email: string | null
          estado: string | null
          id: string
          nome: string
          responsavel: string | null
          status: string
          telefone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cidade?: string | null
          cnpj: string
          created_at?: string
          email?: string | null
          estado?: string | null
          id?: string
          nome: string
          responsavel?: string | null
          status?: string
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          cidade?: string | null
          cnpj?: string
          created_at?: string
          email?: string | null
          estado?: string | null
          id?: string
          nome?: string
          responsavel?: string | null
          status?: string
          telefone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      pnae_proposta_documentos: {
        Row: {
          created_at: string
          file_path: string
          id: string
          nome_arquivo: string
          proposta_id: string
          tipo_documento: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_path: string
          id?: string
          nome_arquivo: string
          proposta_id: string
          tipo_documento?: string
        }
        Update: {
          created_at?: string
          file_path?: string
          id?: string
          nome_arquivo?: string
          proposta_id?: string
          tipo_documento?: string
        }
        Relationships: [
          {
            foreignKeyName: "pnae_proposta_documentos_proposta_id_fkey"
            columns: ["proposta_id"]
            isOneToOne: false
            referencedRelation: "pnae_propostas"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_proposta_itens: {
        Row: {
          created_at: string
          cronograma_entrega: string | null
          edital_item_id: string
          id: string
          preco_ofertado: number
          production_ids: string[] | null
          proposta_id: string
          quantidade_ofertada: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cronograma_entrega?: string | null
          edital_item_id: string
          id?: string
          preco_ofertado: number
          production_ids?: string[] | null
          proposta_id: string
          quantidade_ofertada: number
        }
        Update: {
          created_at?: string
          cronograma_entrega?: string | null
          edital_item_id?: string
          id?: string
          preco_ofertado?: number
          production_ids?: string[] | null
          proposta_id?: string
          quantidade_ofertada?: number
        }
        Relationships: [
          {
            foreignKeyName: "pnae_proposta_itens_edital_item_id_fkey"
            columns: ["edital_item_id"]
            isOneToOne: false
            referencedRelation: "pnae_edital_itens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pnae_proposta_itens_proposta_id_fkey"
            columns: ["proposta_id"]
            isOneToOne: false
            referencedRelation: "pnae_propostas"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_propostas: {
        Row: {
          assinado_em: string | null
          assinado_por: string | null
          cooperativa_id: string
          created_at: string
          edital_id: string
          id: string
          observacoes: string | null
          rascunho: boolean | null
          status: string
          updated_at: string
          valor_total: number | null
        }
        ComputedFields: never
        Insert: {
          assinado_em?: string | null
          assinado_por?: string | null
          cooperativa_id: string
          created_at?: string
          edital_id: string
          id?: string
          observacoes?: string | null
          rascunho?: boolean | null
          status?: string
          updated_at?: string
          valor_total?: number | null
        }
        Update: {
          assinado_em?: string | null
          assinado_por?: string | null
          cooperativa_id?: string
          created_at?: string
          edital_id?: string
          id?: string
          observacoes?: string | null
          rascunho?: boolean | null
          status?: string
          updated_at?: string
          valor_total?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pnae_propostas_cooperativa_id_fkey"
            columns: ["cooperativa_id"]
            isOneToOne: false
            referencedRelation: "pnae_cooperativas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pnae_propostas_edital_id_fkey"
            columns: ["edital_id"]
            isOneToOne: false
            referencedRelation: "pnae_editais"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_termos_compromisso: {
        Row: {
          aceite_digital_em: string | null
          aceite_por: string | null
          ano_referencia: number
          created_at: string
          id: string
          meta_agricultura_familiar: number
          meta_percentual: number
          observacoes: string | null
          prefeitura_id: string
          status: Database["public"]["Enums"]["pnae_termo_status"]
          updated_at: string
          valor_total_pnae: number
        }
        ComputedFields: never
        Insert: {
          aceite_digital_em?: string | null
          aceite_por?: string | null
          ano_referencia: number
          created_at?: string
          id?: string
          meta_agricultura_familiar?: number
          meta_percentual?: number
          observacoes?: string | null
          prefeitura_id: string
          status?: Database["public"]["Enums"]["pnae_termo_status"]
          updated_at?: string
          valor_total_pnae?: number
        }
        Update: {
          aceite_digital_em?: string | null
          aceite_por?: string | null
          ano_referencia?: number
          created_at?: string
          id?: string
          meta_agricultura_familiar?: number
          meta_percentual?: number
          observacoes?: string | null
          prefeitura_id?: string
          status?: Database["public"]["Enums"]["pnae_termo_status"]
          updated_at?: string
          valor_total_pnae?: number
        }
        Relationships: [
          {
            foreignKeyName: "pnae_termos_compromisso_prefeitura_id_fkey"
            columns: ["prefeitura_id"]
            isOneToOne: false
            referencedRelation: "pnae_prefeituras"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_tomada_preco_itens: {
        Row: {
          created_at: string
          especificacao: string | null
          id: string
          nome_produto: string
          quantidade: number
          tomada_preco_id: string
          unidade: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          especificacao?: string | null
          id?: string
          nome_produto: string
          quantidade?: number
          tomada_preco_id: string
          unidade?: string
        }
        Update: {
          created_at?: string
          especificacao?: string | null
          id?: string
          nome_produto?: string
          quantidade?: number
          tomada_preco_id?: string
          unidade?: string
        }
        Relationships: [
          {
            foreignKeyName: "pnae_tomada_preco_itens_tomada_preco_id_fkey"
            columns: ["tomada_preco_id"]
            isOneToOne: false
            referencedRelation: "pnae_tomada_precos"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_tomada_preco_respostas: {
        Row: {
          cooperativa_id: string
          created_at: string
          id: string
          item_id: string
          observacao: string | null
          preco_ofertado: number
          tomada_preco_id: string
        }
        ComputedFields: never
        Insert: {
          cooperativa_id: string
          created_at?: string
          id?: string
          item_id: string
          observacao?: string | null
          preco_ofertado: number
          tomada_preco_id: string
        }
        Update: {
          cooperativa_id?: string
          created_at?: string
          id?: string
          item_id?: string
          observacao?: string | null
          preco_ofertado?: number
          tomada_preco_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pnae_tomada_preco_respostas_cooperativa_id_fkey"
            columns: ["cooperativa_id"]
            isOneToOne: false
            referencedRelation: "pnae_cooperativas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pnae_tomada_preco_respostas_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "pnae_tomada_preco_itens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pnae_tomada_preco_respostas_tomada_preco_id_fkey"
            columns: ["tomada_preco_id"]
            isOneToOne: false
            referencedRelation: "pnae_tomada_precos"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_tomada_precos: {
        Row: {
          created_at: string
          data_limite: string
          descricao: string | null
          id: string
          prefeitura_id: string | null
          status: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_limite: string
          descricao?: string | null
          id?: string
          prefeitura_id?: string | null
          status?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          data_limite?: string
          descricao?: string | null
          id?: string
          prefeitura_id?: string | null
          status?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pnae_tomada_precos_prefeitura_id_fkey"
            columns: ["prefeitura_id"]
            isOneToOne: false
            referencedRelation: "pnae_prefeituras"
            referencedColumns: ["id"]
          },
        ]
      }
      pnae_usuarios: {
        Row: {
          created_at: string | null
          email: string
          id: string
          is_active: boolean | null
          nome: string
          organization_name: string | null
          prefeitura_id: string | null
          senha: string
          tipo: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          email: string
          id?: string
          is_active?: boolean | null
          nome: string
          organization_name?: string | null
          prefeitura_id?: string | null
          senha: string
          tipo: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string
          id?: string
          is_active?: boolean | null
          nome?: string
          organization_name?: string | null
          prefeitura_id?: string | null
          senha?: string
          tipo?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pnae_usuarios_prefeitura_id_fkey"
            columns: ["prefeitura_id"]
            isOneToOne: false
            referencedRelation: "pnae_prefeituras"
            referencedColumns: ["id"]
          },
        ]
      }
      producer_limits: {
        Row: {
          annual_limit: number
          created_at: string
          id: string
          member_id: string
          organization_id: string | null
          program_type: string
          updated_at: string
          used_amount: number
          year: number
        }
        ComputedFields: never
        Insert: {
          annual_limit: number
          created_at?: string
          id?: string
          member_id: string
          organization_id?: string | null
          program_type: string
          updated_at?: string
          used_amount?: number
          year: number
        }
        Update: {
          annual_limit?: number
          created_at?: string
          id?: string
          member_id?: string
          organization_id?: string | null
          program_type?: string
          updated_at?: string
          used_amount?: number
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "producer_limits_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      producer_program_limits: {
        Row: {
          annual_limit: number
          created_at: string
          id: string
          member_id: string
          organization_id: string | null
          program_type: Database["public"]["Enums"]["government_program_type"]
          remaining_amount: number | null
          updated_at: string
          used_amount: number
          year: number
        }
        ComputedFields: never
        Insert: {
          annual_limit?: number
          created_at?: string
          id?: string
          member_id: string
          organization_id?: string | null
          program_type: Database["public"]["Enums"]["government_program_type"]
          remaining_amount?: never
          updated_at?: string
          used_amount?: number
          year?: number
        }
        Update: {
          annual_limit?: number
          created_at?: string
          id?: string
          member_id?: string
          organization_id?: string | null
          program_type?: Database["public"]["Enums"]["government_program_type"]
          remaining_amount?: never
          updated_at?: string
          used_amount?: number
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "producer_program_limits_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      production_contract_links: {
        Row: {
          contract_product_id: string
          created_at: string
          delivered_at: string | null
          delivery_route_out_id: string | null
          id: string
          linked_quantity: number
          organization_id: string | null
          production_id: string | null
          source_member_name: string | null
          stock_item_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contract_product_id: string
          created_at?: string
          delivered_at?: string | null
          delivery_route_out_id?: string | null
          id?: string
          linked_quantity: number
          organization_id?: string | null
          production_id?: string | null
          source_member_name?: string | null
          stock_item_id?: string | null
          updated_at?: string
        }
        Update: {
          contract_product_id?: string
          created_at?: string
          delivered_at?: string | null
          delivery_route_out_id?: string | null
          id?: string
          linked_quantity?: number
          organization_id?: string | null
          production_id?: string | null
          source_member_name?: string | null
          stock_item_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "production_contract_links_contract_product_id_fkey"
            columns: ["contract_product_id"]
            isOneToOne: false
            referencedRelation: "contract_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_contract_links_delivery_route_out_id_fkey"
            columns: ["delivery_route_out_id"]
            isOneToOne: false
            referencedRelation: "delivery_routes_out"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_contract_links_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_contract_links_production_id_fkey"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "member_production"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_contract_links_stock_item_id_fkey"
            columns: ["stock_item_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["id"]
          },
        ]
      }
      production_delivery: {
        Row: {
          actual_delivery_date: string | null
          contract_id: string
          created_at: string
          delivery_location: string | null
          delivery_point_id: string | null
          delivery_status: string
          driver_id: string | null
          expected_delivery_date: string | null
          id: string
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          actual_delivery_date?: string | null
          contract_id: string
          created_at?: string
          delivery_location?: string | null
          delivery_point_id?: string | null
          delivery_status?: string
          driver_id?: string | null
          expected_delivery_date?: string | null
          id?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          actual_delivery_date?: string | null
          contract_id?: string
          created_at?: string
          delivery_location?: string | null
          delivery_point_id?: string | null
          delivery_status?: string
          driver_id?: string | null
          expected_delivery_date?: string | null
          id?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "production_delivery_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "paa_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_delivery_delivery_point_id_fkey"
            columns: ["delivery_point_id"]
            isOneToOne: false
            referencedRelation: "delivery_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_delivery_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_delivery_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      production_payments: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          organization_id: string | null
          payment_date: string
          production_id: string
          route_id: string
          status: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          organization_id?: string | null
          payment_date: string
          production_id: string
          route_id: string
          status?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          organization_id?: string | null
          payment_date?: string
          production_id?: string
          route_id?: string
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_production_payments_production"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "member_production"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_production_payments_route"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "delivery_routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_payments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          category: string | null
          cclasstrib: string | null
          cest: string | null
          cfop_padrao: string | null
          codigo: string | null
          created_at: string
          csosn_padrao: string | null
          cst_ibscbs: string | null
          cst_padrao: string | null
          descricao_catalogo: string | null
          description: string | null
          disponivel_catalogo: boolean | null
          estoque_venda: number | null
          id: string
          image_url: string | null
          is_active: boolean
          name: string
          ncm: string | null
          organization_id: string | null
          origem: string | null
          price_per_unit: number
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          cclasstrib?: string | null
          cest?: string | null
          cfop_padrao?: string | null
          codigo?: string | null
          created_at?: string
          csosn_padrao?: string | null
          cst_ibscbs?: string | null
          cst_padrao?: string | null
          descricao_catalogo?: string | null
          description?: string | null
          disponivel_catalogo?: boolean | null
          estoque_venda?: number | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          name: string
          ncm?: string | null
          organization_id?: string | null
          origem?: string | null
          price_per_unit?: number
          unit?: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          cclasstrib?: string | null
          cest?: string | null
          cfop_padrao?: string | null
          codigo?: string | null
          created_at?: string
          csosn_padrao?: string | null
          cst_ibscbs?: string | null
          cst_padrao?: string | null
          descricao_catalogo?: string | null
          description?: string | null
          disponivel_catalogo?: boolean | null
          estoque_venda?: number | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          name?: string
          ncm?: string | null
          organization_id?: string | null
          origem?: string | null
          price_per_unit?: number
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          id: string
          is_active: boolean
          name: string
          organization_id: string | null
          role: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          is_active?: boolean
          name: string
          organization_id?: string | null
          role?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string | null
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          city: string | null
          created_at: string
          description: string | null
          id: string
          name: string
          organization_id: string | null
          state: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
          organization_id?: string | null
          state?: string | null
          updated_at?: string
        }
        Update: {
          city?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          organization_id?: string | null
          state?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      prospeccao_campanhas: {
        Row: {
          cidade: string | null
          created_at: string
          created_by: string | null
          creditos_usados: number
          estado: string | null
          id: string
          limite_creditos: number
          nome: string
          organization_id: string
          produtos: string[]
          tipos: string[]
          total_encontrados: number
          total_novos: number
        }
        ComputedFields: never
        Insert: {
          cidade?: string | null
          created_at?: string
          created_by?: string | null
          creditos_usados?: number
          estado?: string | null
          id?: string
          limite_creditos?: number
          nome: string
          organization_id: string
          produtos?: string[]
          tipos?: string[]
          total_encontrados?: number
          total_novos?: number
        }
        Update: {
          cidade?: string | null
          created_at?: string
          created_by?: string | null
          creditos_usados?: number
          estado?: string | null
          id?: string
          limite_creditos?: number
          nome?: string
          organization_id?: string
          produtos?: string[]
          tipos?: string[]
          total_encontrados?: number
          total_novos?: number
        }
        Relationships: [
          {
            foreignKeyName: "prospeccao_campanhas_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      prospeccao_credits: {
        Row: {
          created_at: string | null
          creditos_total: number
          creditos_usados: number
          id: string
          mes_referencia: string
          organization_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          creditos_total?: number
          creditos_usados?: number
          id?: string
          mes_referencia: string
          organization_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          creditos_total?: number
          creditos_usados?: number
          id?: string
          mes_referencia?: string
          organization_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "prospeccao_credits_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_campaign_adhesions: {
        Row: {
          amount_due: number | null
          campaign_id: string
          created_at: string
          discounted_amount: number
          id: string
          member_id: string
          notes: string | null
          organization_id: string
          paid_at: string | null
          payment_status: string
          quantity: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_due?: number | null
          campaign_id: string
          created_at?: string
          discounted_amount?: number
          id?: string
          member_id: string
          notes?: string | null
          organization_id: string
          paid_at?: string | null
          payment_status?: string
          quantity: number
          updated_at?: string
        }
        Update: {
          amount_due?: number | null
          campaign_id?: string
          created_at?: string
          discounted_amount?: number
          id?: string
          member_id?: string
          notes?: string | null
          organization_id?: string
          paid_at?: string | null
          payment_status?: string
          quantity?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_campaign_adhesions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "purchase_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_campaign_adhesions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_campaign_adhesions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_campaign_quotes: {
        Row: {
          campaign_id: string
          created_at: string
          delivery_days: number | null
          file_name: string | null
          file_path: string | null
          freight: number
          id: string
          is_winner: boolean
          notes: string | null
          organization_id: string
          payment_terms: string | null
          supplier_contact: string | null
          supplier_name: string
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          delivery_days?: number | null
          file_name?: string | null
          file_path?: string | null
          freight?: number
          id?: string
          is_winner?: boolean
          notes?: string | null
          organization_id: string
          payment_terms?: string | null
          supplier_contact?: string | null
          supplier_name: string
          unit_price: number
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          delivery_days?: number | null
          file_name?: string | null
          file_path?: string | null
          freight?: number
          id?: string
          is_winner?: boolean
          notes?: string | null
          organization_id?: string
          payment_terms?: string | null
          supplier_contact?: string | null
          supplier_name?: string
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_campaign_quotes_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "purchase_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_campaign_quotes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_campaigns: {
        Row: {
          choice_reason: string | null
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string
          estimated_price: number | null
          final_freight: number | null
          final_price: number | null
          final_total: number | null
          id: string
          max_quantity: number | null
          min_quantity: number | null
          min_total_quantity: number | null
          name: string
          notified_at: string | null
          organization_id: string
          photo_url: string | null
          starts_at: string
          status: string
          unit: string
          updated_at: string
          winning_quote_id: string | null
        }
        ComputedFields: never
        Insert: {
          choice_reason?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at: string
          estimated_price?: number | null
          final_freight?: number | null
          final_price?: number | null
          final_total?: number | null
          id?: string
          max_quantity?: number | null
          min_quantity?: number | null
          min_total_quantity?: number | null
          name: string
          notified_at?: string | null
          organization_id: string
          photo_url?: string | null
          starts_at: string
          status?: string
          unit?: string
          updated_at?: string
          winning_quote_id?: string | null
        }
        Update: {
          choice_reason?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string
          estimated_price?: number | null
          final_freight?: number | null
          final_price?: number | null
          final_total?: number | null
          id?: string
          max_quantity?: number | null
          min_quantity?: number | null
          min_total_quantity?: number | null
          name?: string
          notified_at?: string | null
          organization_id?: string
          photo_url?: string | null
          starts_at?: string
          status?: string
          unit?: string
          updated_at?: string
          winning_quote_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_campaigns_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      radar_chamada_versoes: {
        Row: {
          arquivos: NonNullable<Json>
          captured_at: string
          chamada_id: string
          hash: string
          id: string
          organization_id: string
          raw: Json | null
          texto: string | null
          tipo: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          arquivos?: NonNullable<Json>
          captured_at?: string
          chamada_id: string
          hash: string
          id?: string
          organization_id: string
          raw?: Json | null
          texto?: string | null
          tipo?: string
          url?: string | null
        }
        Update: {
          arquivos?: NonNullable<Json>
          captured_at?: string
          chamada_id?: string
          hash?: string
          id?: string
          organization_id?: string
          raw?: Json | null
          texto?: string | null
          tipo?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "radar_chamada_versoes_chamada_id_fkey"
            columns: ["chamada_id"]
            isOneToOne: false
            referencedRelation: "radar_chamadas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "radar_chamada_versoes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      radar_chamadas: {
        Row: {
          aderencia: number | null
          ano: number | null
          chave: string
          cnpj_comprador: string | null
          codigo_ibge: string | null
          comparacao: Json | null
          confirmada: boolean
          created_at: string
          data_abertura: string | null
          data_publicacao: string | null
          extracao: Json | null
          id: string
          itens: NonNullable<Json>
          lat: number | null
          lng: number | null
          minuta: string | null
          municipio: string | null
          numero: string | null
          numero_controle_pncp: string | null
          objeto: string | null
          organization_id: string
          orgao: string | null
          origem: string
          pendencias: NonNullable<Json>
          prazo_final: string | null
          resumo_compatibilidade: string | null
          revisao_status: string
          sequencial: number | null
          status: string
          uf: string | null
          ultima_atualizacao_fonte: string | null
          updated_at: string
          url_origem: string | null
        }
        ComputedFields: never
        Insert: {
          aderencia?: number | null
          ano?: number | null
          chave: string
          cnpj_comprador?: string | null
          codigo_ibge?: string | null
          comparacao?: Json | null
          confirmada?: boolean
          created_at?: string
          data_abertura?: string | null
          data_publicacao?: string | null
          extracao?: Json | null
          id?: string
          itens?: NonNullable<Json>
          lat?: number | null
          lng?: number | null
          minuta?: string | null
          municipio?: string | null
          numero?: string | null
          numero_controle_pncp?: string | null
          objeto?: string | null
          organization_id: string
          orgao?: string | null
          origem?: string
          pendencias?: NonNullable<Json>
          prazo_final?: string | null
          resumo_compatibilidade?: string | null
          revisao_status?: string
          sequencial?: number | null
          status?: string
          uf?: string | null
          ultima_atualizacao_fonte?: string | null
          updated_at?: string
          url_origem?: string | null
        }
        Update: {
          aderencia?: number | null
          ano?: number | null
          chave?: string
          cnpj_comprador?: string | null
          codigo_ibge?: string | null
          comparacao?: Json | null
          confirmada?: boolean
          created_at?: string
          data_abertura?: string | null
          data_publicacao?: string | null
          extracao?: Json | null
          id?: string
          itens?: NonNullable<Json>
          lat?: number | null
          lng?: number | null
          minuta?: string | null
          municipio?: string | null
          numero?: string | null
          numero_controle_pncp?: string | null
          objeto?: string | null
          organization_id?: string
          orgao?: string | null
          origem?: string
          pendencias?: NonNullable<Json>
          prazo_final?: string | null
          resumo_compatibilidade?: string | null
          revisao_status?: string
          sequencial?: number | null
          status?: string
          uf?: string | null
          ultima_atualizacao_fonte?: string | null
          updated_at?: string
          url_origem?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "radar_chamadas_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      radar_cron_token: {
        Row: {
          id: number
          token: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          token?: string
        }
        Update: {
          id?: number
          token?: string
        }
        Relationships: []
      }
      radar_execucoes: {
        Row: {
          cursor_data: string | null
          detalhes: NonNullable<Json>
          finished_at: string | null
          id: string
          organization_id: string
          started_at: string
          status: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          cursor_data?: string | null
          detalhes?: NonNullable<Json>
          finished_at?: string | null
          id?: string
          organization_id: string
          started_at?: string
          status?: string
          tipo: string
        }
        Update: {
          cursor_data?: string | null
          detalhes?: NonNullable<Json>
          finished_at?: string | null
          id?: string
          organization_id?: string
          started_at?: string
          status?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "radar_execucoes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      radar_fontes: {
        Row: {
          ativo: boolean
          created_at: string
          distancia_km: number | null
          estado: NonNullable<Json>
          id: string
          municipio: string | null
          nome: string
          organization_id: string
          sugerida_por_ia: boolean
          tipo: string
          ultima_leitura_ok: string | null
          ultima_verificacao: string | null
          ultimo_hash: string | null
          ultimo_id_lido: number | null
          ultimo_resultado: number | null
          ultimo_status: string | null
          url: string
          url_efetiva: string | null
          verificada: boolean
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          distancia_km?: number | null
          estado?: NonNullable<Json>
          id?: string
          municipio?: string | null
          nome: string
          organization_id: string
          sugerida_por_ia?: boolean
          tipo?: string
          ultima_leitura_ok?: string | null
          ultima_verificacao?: string | null
          ultimo_hash?: string | null
          ultimo_id_lido?: number | null
          ultimo_resultado?: number | null
          ultimo_status?: string | null
          url: string
          url_efetiva?: string | null
          verificada?: boolean
        }
        Update: {
          ativo?: boolean
          created_at?: string
          distancia_km?: number | null
          estado?: NonNullable<Json>
          id?: string
          municipio?: string | null
          nome?: string
          organization_id?: string
          sugerida_por_ia?: boolean
          tipo?: string
          ultima_leitura_ok?: string | null
          ultima_verificacao?: string | null
          ultimo_hash?: string | null
          ultimo_id_lido?: number | null
          ultimo_resultado?: number | null
          ultimo_status?: string | null
          url?: string
          url_efetiva?: string | null
          verificada?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "radar_fontes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      radar_municipios: {
        Row: {
          codigo_ibge: string
          lat: number
          lng: number
          nome: string
          uf: string
        }
        ComputedFields: never
        Insert: {
          codigo_ibge: string
          lat: number
          lng: number
          nome: string
          uf: string
        }
        Update: {
          codigo_ibge?: string
          lat?: number
          lng?: number
          nome?: string
          uf?: string
        }
        Relationships: []
      }
      radar_perfil: {
        Row: {
          base_codigo_ibge: string | null
          base_lat: number | null
          base_lng: number | null
          base_municipio: string | null
          beneficiamento: boolean
          capacidade_entrega: string | null
          certificacoes: string[]
          created_at: string
          documentos: string[]
          id: string
          modalidades: number[]
          monitor_ativo: boolean
          municipios: string[]
          organization_id: string
          raio_km: number | null
          termos_busca: string[]
          ufs: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_codigo_ibge?: string | null
          base_lat?: number | null
          base_lng?: number | null
          base_municipio?: string | null
          beneficiamento?: boolean
          capacidade_entrega?: string | null
          certificacoes?: string[]
          created_at?: string
          documentos?: string[]
          id?: string
          modalidades?: number[]
          monitor_ativo?: boolean
          municipios?: string[]
          organization_id: string
          raio_km?: number | null
          termos_busca?: string[]
          ufs?: string[]
          updated_at?: string
        }
        Update: {
          base_codigo_ibge?: string | null
          base_lat?: number | null
          base_lng?: number | null
          base_municipio?: string | null
          beneficiamento?: boolean
          capacidade_entrega?: string | null
          certificacoes?: string[]
          created_at?: string
          documentos?: string[]
          id?: string
          modalidades?: number[]
          monitor_ativo?: boolean
          municipios?: string[]
          organization_id?: string
          raio_km?: number | null
          termos_busca?: string[]
          ufs?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "radar_perfil_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      radar_produtos: {
        Row: {
          created_at: string
          id: string
          nome: string
          observacoes: string | null
          organization_id: string
          origem: string | null
          sinonimos: string[]
          unidade: string
          updated_at: string
          volume_mensal: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nome: string
          observacoes?: string | null
          organization_id: string
          origem?: string | null
          sinonimos?: string[]
          unidade?: string
          updated_at?: string
          volume_mensal?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          observacoes?: string | null
          organization_id?: string
          origem?: string | null
          sinonimos?: string[]
          unidade?: string
          updated_at?: string
          volume_mensal?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "radar_produtos_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_transactions: {
        Row: {
          amount: number
          bank_account_id: string | null
          created_at: string
          description: string
          end_date: string | null
          frequency: string
          id: string
          is_active: boolean | null
          next_due_date: string
          organization_id: string | null
          project_id: string | null
          start_date: string
          transaction_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          bank_account_id?: string | null
          created_at?: string
          description: string
          end_date?: string | null
          frequency: string
          id?: string
          is_active?: boolean | null
          next_due_date: string
          organization_id?: string | null
          project_id?: string | null
          start_date: string
          transaction_type: string
          updated_at?: string
        }
        Update: {
          amount?: number
          bank_account_id?: string | null
          created_at?: string
          description?: string
          end_date?: string | null
          frequency?: string
          id?: string
          is_active?: boolean | null
          next_due_date?: string
          organization_id?: string | null
          project_id?: string | null
          start_date?: string
          transaction_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_transactions_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_transactions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_transactions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      revenue_types: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          organization_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          organization_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "revenue_types_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      route_productions: {
        Row: {
          created_at: string
          delivery_order: number
          id: string
          organization_id: string | null
          original_quantity: number | null
          production_id: string
          route_id: string
          validated_at: string | null
          validated_by: string | null
          validated_quantity: number | null
          validation_notes: string | null
          validation_status: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delivery_order?: number
          id?: string
          organization_id?: string | null
          original_quantity?: number | null
          production_id: string
          route_id: string
          validated_at?: string | null
          validated_by?: string | null
          validated_quantity?: number | null
          validation_notes?: string | null
          validation_status?: string | null
        }
        Update: {
          created_at?: string
          delivery_order?: number
          id?: string
          organization_id?: string | null
          original_quantity?: number | null
          production_id?: string
          route_id?: string
          validated_at?: string | null
          validated_by?: string | null
          validated_quantity?: number | null
          validation_notes?: string | null
          validation_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "route_productions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "route_productions_production_id_fkey"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "member_production"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "route_productions_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "delivery_routes"
            referencedColumns: ["id"]
          },
        ]
      }
      shopping_cart: {
        Row: {
          created_at: string
          government_entity_id: string
          id: string
          organization_id: string | null
          production_id: string
          requested_quantity: number
          session_id: string | null
          total_price: number | null
          unit_price: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          government_entity_id: string
          id?: string
          organization_id?: string | null
          production_id: string
          requested_quantity: number
          session_id?: string | null
          total_price?: number | null
          unit_price?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          government_entity_id?: string
          id?: string
          organization_id?: string | null
          production_id?: string
          requested_quantity?: number
          session_id?: string | null
          total_price?: number | null
          unit_price?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_cart_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_items: {
        Row: {
          collection_date: string
          created_at: string
          id: string
          member_name: string
          organization_id: string | null
          product_type: string
          quality_grade: string | null
          quantity: number
          reserved_quantity: number | null
          route_production_id: string | null
          sale_price: number | null
          status: string
          total_value: number | null
          unit: string
          updated_at: string
          value_per_unit: number | null
        }
        ComputedFields: never
        Insert: {
          collection_date: string
          created_at?: string
          id?: string
          member_name: string
          organization_id?: string | null
          product_type: string
          quality_grade?: string | null
          quantity: number
          reserved_quantity?: number | null
          route_production_id?: string | null
          sale_price?: number | null
          status?: string
          total_value?: number | null
          unit?: string
          updated_at?: string
          value_per_unit?: number | null
        }
        Update: {
          collection_date?: string
          created_at?: string
          id?: string
          member_name?: string
          organization_id?: string | null
          product_type?: string
          quality_grade?: string | null
          quantity?: number
          reserved_quantity?: number | null
          route_production_id?: string | null
          sale_price?: number | null
          status?: string
          total_value?: number | null
          unit?: string
          updated_at?: string
          value_per_unit?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          created_at: string
          id: string
          integrated_to_cashflow: boolean
          movement_date: string
          movement_type: string
          notes: string | null
          organization_id: string | null
          product_id: string
          quantity: number
          reason: string | null
          reference_document: string | null
          store_id: string
          total_cost: number | null
          total_revenue: number | null
          unit_cost: number | null
          unit_price: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          integrated_to_cashflow?: boolean
          movement_date?: string
          movement_type: string
          notes?: string | null
          organization_id?: string | null
          product_id: string
          quantity: number
          reason?: string | null
          reference_document?: string | null
          store_id: string
          total_cost?: number | null
          total_revenue?: number | null
          unit_cost?: number | null
          unit_price?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          integrated_to_cashflow?: boolean
          movement_date?: string
          movement_type?: string
          notes?: string | null
          organization_id?: string | null
          product_id?: string
          quantity?: number
          reason?: string | null
          reference_document?: string | null
          store_id?: string
          total_cost?: number | null
          total_revenue?: number | null
          unit_cost?: number | null
          unit_price?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_products: {
        Row: {
          barcode: string | null
          category: string | null
          cost_price: number | null
          created_at: string
          current_stock: number
          description: string | null
          id: string
          is_active: boolean
          max_stock: number | null
          min_stock: number | null
          name: string
          organization_id: string | null
          sale_price: number
          store_id: string
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          category?: string | null
          cost_price?: number | null
          created_at?: string
          current_stock?: number
          description?: string | null
          id?: string
          is_active?: boolean
          max_stock?: number | null
          min_stock?: number | null
          name: string
          organization_id?: string | null
          sale_price: number
          store_id: string
          unit?: string
          updated_at?: string
        }
        Update: {
          barcode?: string | null
          category?: string | null
          cost_price?: number | null
          created_at?: string
          current_stock?: number
          description?: string | null
          id?: string
          is_active?: boolean
          max_stock?: number | null
          min_stock?: number | null
          name?: string
          organization_id?: string | null
          sale_price?: number
          store_id?: string
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_products_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_products_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      stores: {
        Row: {
          address: string | null
          city: string | null
          created_at: string
          description: string | null
          email: string | null
          id: string
          is_active: boolean
          manager_name: string | null
          name: string
          organization_id: string | null
          phone: string | null
          state: string | null
          store_type: string
          updated_at: string
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          created_at?: string
          description?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          manager_name?: string | null
          name: string
          organization_id?: string | null
          phone?: string | null
          state?: string | null
          store_type?: string
          updated_at?: string
          zip_code?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          created_at?: string
          description?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          manager_name?: string | null
          name?: string
          organization_id?: string | null
          phone?: string | null
          state?: string | null
          store_type?: string
          updated_at?: string
          zip_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stores_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      tabela_frete: {
        Row: {
          ativo: boolean
          cidade: string
          created_at: string
          dia_corte: string | null
          dias_entrega: number | null
          estado: string
          horario_corte: string | null
          horario_fim: string | null
          horario_inicio: string | null
          id: string
          observacoes_entrega: string | null
          organization_id: string
          quantidade_frete_gratis: number | null
          quantidade_minima: number | null
          updated_at: string
          valor_frete: number
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          cidade: string
          created_at?: string
          dia_corte?: string | null
          dias_entrega?: number | null
          estado?: string
          horario_corte?: string | null
          horario_fim?: string | null
          horario_inicio?: string | null
          id?: string
          observacoes_entrega?: string | null
          organization_id: string
          quantidade_frete_gratis?: number | null
          quantidade_minima?: number | null
          updated_at?: string
          valor_frete?: number
        }
        Update: {
          ativo?: boolean
          cidade?: string
          created_at?: string
          dia_corte?: string | null
          dias_entrega?: number | null
          estado?: string
          horario_corte?: string | null
          horario_fim?: string | null
          horario_inicio?: string | null
          id?: string
          observacoes_entrega?: string | null
          organization_id?: string
          quantidade_frete_gratis?: number | null
          quantidade_minima?: number | null
          updated_at?: string
          valor_frete?: number
        }
        Relationships: [
          {
            foreignKeyName: "tabela_frete_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      textos_prospeccao: {
        Row: {
          ativo: boolean | null
          categoria: string | null
          created_at: string | null
          id: string
          organization_id: string
          texto: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          categoria?: string | null
          created_at?: string | null
          id?: string
          organization_id: string
          texto: string
          titulo: string
        }
        Update: {
          ativo?: boolean | null
          categoria?: string | null
          created_at?: string | null
          id?: string
          organization_id?: string
          texto?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "textos_prospeccao_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      training_videos: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          is_published: boolean
          sort_order: number
          storage_path: string | null
          title: string
          updated_at: string
          youtube_url: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_published?: boolean
          sort_order?: number
          storage_path?: string | null
          title: string
          updated_at?: string
          youtube_url?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_published?: boolean
          sort_order?: number
          storage_path?: string | null
          title?: string
          updated_at?: string
          youtube_url?: string | null
        }
        Relationships: []
      }
      user_organizations: {
        Row: {
          created_at: string | null
          id: string
          is_default: boolean | null
          organization_id: string
          role: Database["public"]["Enums"]["org_role"]
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          is_default?: boolean | null
          organization_id: string
          role?: Database["public"]["Enums"]["org_role"]
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          is_default?: boolean | null
          organization_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_organizations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_permissions: {
        Row: {
          can_access: boolean
          created_at: string
          id: string
          page_route: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_access?: boolean
          created_at?: string
          id?: string
          page_route: string
          updated_at?: string
          user_id: string
        }
        Update: {
          can_access?: boolean
          created_at?: string
          id?: string
          page_route?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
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
      vehicles: {
        Row: {
          brand: string | null
          capacity_kg: number | null
          created_at: string
          id: string
          is_active: boolean
          model: string
          organization_id: string | null
          plate: string
          updated_at: string
          year: number | null
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          capacity_kg?: number | null
          created_at?: string
          id?: string
          is_active?: boolean
          model: string
          organization_id?: string | null
          plate: string
          updated_at?: string
          year?: number | null
        }
        Update: {
          brand?: string | null
          capacity_kg?: number | null
          created_at?: string
          id?: string
          is_active?: boolean
          model?: string
          organization_id?: string | null
          plate?: string
          updated_at?: string
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_instances: {
        Row: {
          api_key: string
          base_url: string
          created_at: string | null
          id: string
          instance_name: string
          instance_type: string | null
          is_connected: boolean | null
          organization_id: string
          status: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          api_key: string
          base_url: string
          created_at?: string | null
          id?: string
          instance_name: string
          instance_type?: string | null
          is_connected?: boolean | null
          organization_id: string
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          api_key?: string
          base_url?: string
          created_at?: string | null
          id?: string
          instance_name?: string
          instance_type?: string | null
          is_connected?: boolean | null
          organization_id?: string
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_instances_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_messages: {
        Row: {
          contact_name: string | null
          content: string | null
          created_at: string | null
          direction: string
          id: string
          instance_type: string
          message_id: string | null
          message_type: string | null
          organization_id: string
          phone: string
        }
        ComputedFields: never
        Insert: {
          contact_name?: string | null
          content?: string | null
          created_at?: string | null
          direction: string
          id?: string
          instance_type?: string
          message_id?: string | null
          message_type?: string | null
          organization_id: string
          phone: string
        }
        Update: {
          contact_name?: string | null
          content?: string | null
          created_at?: string | null
          direction?: string
          id?: string
          instance_type?: string
          message_id?: string | null
          message_type?: string | null
          organization_id?: string
          phone?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_messages_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      confirmar_repasse: {
        Args: { _comprovante?: string; _descontos?: Json; _logistica: number; _preco: number; _production_id: string; _route_id: string }
        Returns: string
      }
      cota_quitar_com_entrada: { Args: { _inflow_id: string }; Returns: undefined }
      desfazer_cota: { Args: { _quota_payment_id: string }; Returns: undefined }
      automacao_configurar: { Args: { _emails: string[]; _enabled: boolean; _key: string; _min_fit: number; _org: string }; Returns: undefined }
      automacoes_painel: { Args: { _org: string }; Returns: Json }
      alertas_da_cooperativa: { Args: { _org: string }; Returns: Json }
      aviso_destinatarios: { Args: { _ids?: string[] | null; _org: string; _tipo: string; _valor?: string | null }; Returns: Json }
      aviso_opcoes: { Args: { _org: string }; Returns: Json }
      aviso_pessoas: { Args: { _campaign: string }; Returns: Json }
      avisos_enviados: { Args: { _org: string }; Returns: Json }
      renovar_documento: { Args: { _arquivo: string | null; _emissao: string | null; _emissor: string; _id: string; _nome_arquivo: string | null; _numero: string; _obs: string; _validade: string | null }; Returns: number }
      desfazer_desconto: { Args: { _discount_id: string }; Returns: undefined }
      receber_cota: { Args: { _data: string; _member_id: string; _metodo: string; _valor: number }; Returns: string }
      generate_client_alerts: {
        Args: { _contract: string }
        Returns: undefined
      }
      get_api_usage_summary: {
        Args: { p_month: string; p_org?: string }
        Returns: Json
      }
      get_available_quantity: {
        Args: { contract_product_id: string }
        Returns: number
      }
      get_current_organization_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_master_users_for_system_manager: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          organization_id: string
          organization_name: string
          profile_email: string
          profile_is_active: boolean
          profile_name: string
          role: string
          user_id: string
        }[]
      }
      get_my_client_org_slug: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_my_client_stock: { Args: { _contract_id?: string }; Returns: Json }
      get_my_contract_deliveries: {
        Args: Record<PropertyKey, never>
        Returns: {
          contract_product_id: string
          created_at: string
          delivered_at: string
          delivery_route_out_id: string
          id: string
          linked_quantity: number
          product_type: string
          route_code: string
          route_date: string
          unit: string
          value_per_unit: number
        }[]
      }
      get_org_metrics: { Args: { p_org: string }; Returns: Json }
      get_system_metrics: { Args: Record<PropertyKey, never>; Returns: Json }
      get_user_contract: { Args: { _user_id: string }; Returns: string }
      get_user_contract_producers: {
        Args: { _user_id: string }
        Returns: {
          member_id: string
        }[]
      }
      has_org_role: {
        Args: {
          org_id: string
          required_role: Database["public"]["Enums"]["org_role"]
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_system_manager: { Args: Record<PropertyKey, never>; Returns: boolean }
      manage_client_inventory: {
        Args: { _action: string; _payload: Json }
        Returns: string
      }
      avisar_compra: { Args: { _campaign_id: string }; Returns: number }
      escolher_fornecedor: { Args: { _quote_id: string; _motivo?: string }; Returns: undefined }
      reabrir_compra: { Args: { _campaign_id: string }; Returns: undefined }
      salvar_alocacao: {
        Args: { _alocacoes: Json; _contract_id: string }
        Returns: undefined
      }
      salvar_venda: {
        Args: { _dados: Json; _id: string | null; _itens: Json; _organization_id: string }
        Returns: string
      }
      serve_client_menu: { Args: { _menu_id: string }; Returns: undefined }
      sync_client_stock: { Args: { _contract: string }; Returns: undefined }
      system_manager_exists: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      trigger_send_push: {
        Args: {
          p_body: string
          p_data?: Json
          p_link?: string
          p_member_ids: string[]
          p_organization_id: string
          p_title: string
          p_type: string
        }
        Returns: undefined
      }
      user_has_org_access: { Args: { org_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "user" | "external" | "system_manager"
      cooperative_document_type:
        | "certidao_federal"
        | "certidao_estadual"
        | "certidao_municipal"
        | "certidao_trabalhista"
        | "certidao_fgts"
        | "alvara_funcionamento"
        | "licenca_operacao"
        | "licenca_sanitaria"
        | "licenca_ambiental"
        | "dedetizacao"
        | "laudo_bombeiros"
        | "avcb"
        | "outro"
        | "cnpj"
        | "caf_juridica"
        | "estatuto"
        | "regimento"
        | "ata_posse"
        | "ata_assembleia"
        | "declaracao_producao"
        | "declaracao_limite"
      government_program_type: "PAA" | "PNAE" | "BOTH"
      lead_prioridade: "baixa" | "media" | "alta"
      lead_status:
        | "novo"
        | "contato"
        | "proposta"
        | "negociacao"
        | "convertido"
        | "perdido"
      nfe_operation_type: "saida" | "entrada"
      nfe_purpose: "normal" | "complementar" | "ajuste" | "devolucao"
      nfe_source_type:
        | "venda_avulsa"
        | "pedido_catalogo"
        | "pedido_whatsapp"
        | "contrato_pnae"
        | "contrato_paa"
      nfe_status:
        | "rascunho"
        | "enviada"
        | "autorizada"
        | "rejeitada"
        | "cancelada"
        | "denegada"
        | "processando"
      org_role: "owner" | "admin" | "manager" | "user"
      org_type: "cooperativa" | "prefeitura" | "associacao"
      paa_modality: "institucional" | "estoque" | "doacao"
      pnae_modalidade_ensino:
        | "creche"
        | "integral"
        | "indigena_quilombola"
        | "pre_escola"
        | "aee"
        | "fundamental_medio"
        | "eja"
      pnae_priority:
        | "local"
        | "assentado"
        | "quilombola"
        | "indigena"
        | "organico"
      pnae_termo_status: "rascunho" | "enviado" | "aceito" | "recusado"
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
      app_role: ["admin", "user", "external", "system_manager"],
      cooperative_document_type: [
        "certidao_federal",
        "certidao_estadual",
        "certidao_municipal",
        "certidao_trabalhista",
        "certidao_fgts",
        "alvara_funcionamento",
        "licenca_operacao",
        "licenca_sanitaria",
        "licenca_ambiental",
        "dedetizacao",
        "laudo_bombeiros",
        "avcb",
        "outro",
        "cnpj",
        "caf_juridica",
        "estatuto",
        "regimento",
        "ata_posse",
        "ata_assembleia",
        "declaracao_producao",
        "declaracao_limite",
      ],
      government_program_type: ["PAA", "PNAE", "BOTH"],
      lead_prioridade: ["baixa", "media", "alta"],
      lead_status: [
        "novo",
        "contato",
        "proposta",
        "negociacao",
        "convertido",
        "perdido",
      ],
      nfe_operation_type: ["saida", "entrada"],
      nfe_purpose: ["normal", "complementar", "ajuste", "devolucao"],
      nfe_source_type: [
        "venda_avulsa",
        "pedido_catalogo",
        "pedido_whatsapp",
        "contrato_pnae",
        "contrato_paa",
      ],
      nfe_status: [
        "rascunho",
        "enviada",
        "autorizada",
        "rejeitada",
        "cancelada",
        "denegada",
        "processando",
      ],
      org_role: ["owner", "admin", "manager", "user"],
      org_type: ["cooperativa", "prefeitura", "associacao"],
      paa_modality: ["institucional", "estoque", "doacao"],
      pnae_modalidade_ensino: [
        "creche",
        "integral",
        "indigena_quilombola",
        "pre_escola",
        "aee",
        "fundamental_medio",
        "eja",
      ],
      pnae_priority: [
        "local",
        "assentado",
        "quilombola",
        "indigena",
        "organico",
      ],
      pnae_termo_status: ["rascunho", "enviado", "aceito", "recusado"],
    },
  },
} as const
