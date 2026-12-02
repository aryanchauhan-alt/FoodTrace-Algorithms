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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          at: string
          id: number
          new_data: Json | null
          old_data: Json | null
          record_id: string
          table_name: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id: string
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string
          table_name?: string
        }
        Relationships: []
      }
      batch_input: {
        Row: {
          added_at: string
          batch_id: string
          ingredient_lot_id: string
          quantity_used: number
        }
        Insert: {
          added_at?: string
          batch_id: string
          ingredient_lot_id: string
          quantity_used: number
        }
        Update: {
          added_at?: string
          batch_id?: string
          ingredient_lot_id?: string
          quantity_used?: number
        }
        Relationships: [
          {
            foreignKeyName: "batch_input_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "production_batch"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "batch_input_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "v_production_batch_history"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "batch_input_ingredient_lot_id_fkey"
            columns: ["ingredient_lot_id"]
            isOneToOne: false
            referencedRelation: "ingredient_lot"
            referencedColumns: ["id"]
          },
        ]
      }
      factory: {
        Row: {
          city: string
          created_at: string
          daily_capacity_units: number
          factory_code: string
          fssai_license: string
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          city: string
          created_at?: string
          daily_capacity_units: number
          factory_code: string
          fssai_license: string
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          city?: string
          created_at?: string
          daily_capacity_units?: number
          factory_code?: string
          fssai_license?: string
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      farm: {
        Row: {
          area_hectares: number
          certification: Database["public"]["Enums"]["farm_certification"]
          created_at: string
          district: string
          farm_code: string
          id: string
          latitude: number
          longitude: number
          name: string
          owner_name: string
          state: string
          village: string
        }
        Insert: {
          area_hectares: number
          certification?: Database["public"]["Enums"]["farm_certification"]
          created_at?: string
          district: string
          farm_code: string
          id?: string
          latitude: number
          longitude: number
          name: string
          owner_name: string
          state: string
          village: string
        }
        Update: {
          area_hectares?: number
          certification?: Database["public"]["Enums"]["farm_certification"]
          created_at?: string
          district?: string
          farm_code?: string
          id?: string
          latitude?: number
          longitude?: number
          name?: string
          owner_name?: string
          state?: string
          village?: string
        }
        Relationships: []
      }
      finished_lot: {
        Row: {
          batch_id: string
          created_at: string
          expiry_date: string
          id: string
          lot_code: string
          packaged_on: string
          qr_token: string
          quantity_units: number
          status: Database["public"]["Enums"]["finished_lot_status"]
        }
        Insert: {
          batch_id: string
          created_at?: string
          expiry_date: string
          id?: string
          lot_code: string
          packaged_on: string
          qr_token?: string
          quantity_units: number
          status?: Database["public"]["Enums"]["finished_lot_status"]
        }
        Update: {
          batch_id?: string
          created_at?: string
          expiry_date?: string
          id?: string
          lot_code?: string
          packaged_on?: string
          qr_token?: string
          quantity_units?: number
          status?: Database["public"]["Enums"]["finished_lot_status"]
        }
        Relationships: [
          {
            foreignKeyName: "finished_lot_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "production_batch"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finished_lot_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "v_production_batch_history"
            referencedColumns: ["id"]
          },
        ]
      }
      ingredient: {
        Row: {
          allergen_note: string | null
          category: Database["public"]["Enums"]["ingredient_category"]
          created_at: string
          id: string
          ingredient_code: string
          is_allergen: boolean
          name: string
          storage_condition: Database["public"]["Enums"]["storage_condition"]
          unit: Database["public"]["Enums"]["measure_unit"]
        }
        Insert: {
          allergen_note?: string | null
          category: Database["public"]["Enums"]["ingredient_category"]
          created_at?: string
          id?: string
          ingredient_code: string
          is_allergen?: boolean
          name: string
          storage_condition?: Database["public"]["Enums"]["storage_condition"]
          unit?: Database["public"]["Enums"]["measure_unit"]
        }
        Update: {
          allergen_note?: string | null
          category?: Database["public"]["Enums"]["ingredient_category"]
          created_at?: string
          id?: string
          ingredient_code?: string
          is_allergen?: boolean
          name?: string
          storage_condition?: Database["public"]["Enums"]["storage_condition"]
          unit?: Database["public"]["Enums"]["measure_unit"]
        }
        Relationships: []
      }
      ingredient_lot: {
        Row: {
          created_at: string
          expiry_date: string
          factory_id: string
          farm_id: string
          harvest_date: string
          id: string
          ingredient_id: string
          lot_code: string
          promised_date: string
          quantity_ordered: number
          quantity_received: number
          received_date: string | null
          status: Database["public"]["Enums"]["ingredient_lot_status"]
          supplier_id: string
          unit_cost: number
        }
        Insert: {
          created_at?: string
          expiry_date: string
          factory_id: string
          farm_id: string
          harvest_date: string
          id?: string
          ingredient_id: string
          lot_code: string
          promised_date: string
          quantity_ordered: number
          quantity_received?: number
          received_date?: string | null
          status?: Database["public"]["Enums"]["ingredient_lot_status"]
          supplier_id: string
          unit_cost: number
        }
        Update: {
          created_at?: string
          expiry_date?: string
          factory_id?: string
          farm_id?: string
          harvest_date?: string
          id?: string
          ingredient_id?: string
          lot_code?: string
          promised_date?: string
          quantity_ordered?: number
          quantity_received?: number
          received_date?: string | null
          status?: Database["public"]["Enums"]["ingredient_lot_status"]
          supplier_id?: string
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "ingredient_lot_factory_id_fkey"
            columns: ["factory_id"]
            isOneToOne: false
            referencedRelation: "factory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ingredient_lot_factory_id_fkey"
            columns: ["factory_id"]
            isOneToOne: false
            referencedRelation: "v_production_batch_history"
            referencedColumns: ["factory_id"]
          },
          {
            foreignKeyName: "ingredient_lot_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farm"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ingredient_lot_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredient"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ingredient_lot_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory: {
        Row: {
          finished_lot_id: string
          id: string
          quantity_on_hand: number
          status: Database["public"]["Enums"]["inventory_status"]
          updated_at: string
          warehouse_id: string
        }
        Insert: {
          finished_lot_id: string
          id?: string
          quantity_on_hand?: number
          status?: Database["public"]["Enums"]["inventory_status"]
          updated_at?: string
          warehouse_id: string
        }
        Update: {
          finished_lot_id?: string
          id?: string
          quantity_on_hand?: number
          status?: Database["public"]["Enums"]["inventory_status"]
          updated_at?: string
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_finished_lot_id_fkey"
            columns: ["finished_lot_id"]
            isOneToOne: false
            referencedRelation: "finished_lot"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_finished_lot_id_fkey"
            columns: ["finished_lot_id"]
            isOneToOne: false
            referencedRelation: "v_expiring_inventory"
            referencedColumns: ["finished_lot_id"]
          },
          {
            foreignKeyName: "inventory_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "v_expiring_inventory"
            referencedColumns: ["warehouse_id"]
          },
          {
            foreignKeyName: "inventory_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "v_shipment_tracking"
            referencedColumns: ["warehouse_id"]
          },
          {
            foreignKeyName: "inventory_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "v_warehouse_inventory_summary"
            referencedColumns: ["warehouse_id"]
          },
          {
            foreignKeyName: "inventory_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouse"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_movement: {
        Row: {
          id: number
          inventory_id: string
          moved_at: string
          moved_by: string | null
          movement_type: Database["public"]["Enums"]["movement_type"]
          quantity_delta: number
          reason: string | null
          shipment_id: string | null
        }
        Insert: {
          id?: never
          inventory_id: string
          moved_at?: string
          moved_by?: string | null
          movement_type: Database["public"]["Enums"]["movement_type"]
          quantity_delta: number
          reason?: string | null
          shipment_id?: string | null
        }
        Update: {
          id?: never
          inventory_id?: string
          moved_at?: string
          moved_by?: string | null
          movement_type?: Database["public"]["Enums"]["movement_type"]
          quantity_delta?: number
          reason?: string | null
          shipment_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movement_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "inventory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movement_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "v_expiring_inventory"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "inventory_movement_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "v_inventory_ledger_mismatch"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movement_moved_by_fkey"
            columns: ["moved_by"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movement_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movement_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "v_shipment_tracking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movement_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "v_temperature_excursions"
            referencedColumns: ["shipment_id"]
          },
        ]
      }
      product: {
        Row: {
          category: Database["public"]["Enums"]["product_category"]
          created_at: string
          description: string
          id: string
          image_path: string | null
          is_active: boolean
          min_stock_units: number
          name: string
          net_quantity: number
          net_unit: Database["public"]["Enums"]["net_unit"]
          shelf_life_days: number
          sku: string
          storage_condition: Database["public"]["Enums"]["storage_condition"]
        }
        Insert: {
          category: Database["public"]["Enums"]["product_category"]
          created_at?: string
          description?: string
          id?: string
          image_path?: string | null
          is_active?: boolean
          min_stock_units?: number
          name: string
          net_quantity: number
          net_unit: Database["public"]["Enums"]["net_unit"]
          shelf_life_days: number
          sku: string
          storage_condition?: Database["public"]["Enums"]["storage_condition"]
        }
        Update: {
          category?: Database["public"]["Enums"]["product_category"]
          created_at?: string
          description?: string
          id?: string
          image_path?: string | null
          is_active?: boolean
          min_stock_units?: number
          name?: string
          net_quantity?: number
          net_unit?: Database["public"]["Enums"]["net_unit"]
          shelf_life_days?: number
          sku?: string
          storage_condition?: Database["public"]["Enums"]["storage_condition"]
        }
        Relationships: []
      }
      production_batch: {
        Row: {
          batch_code: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          factory_id: string
          id: string
          line_no: number
          planned_units: number
          product_id: string
          started_at: string
          status: Database["public"]["Enums"]["batch_status"]
          supervisor_name: string
        }
        Insert: {
          batch_code: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          factory_id: string
          id?: string
          line_no?: number
          planned_units: number
          product_id: string
          started_at?: string
          status?: Database["public"]["Enums"]["batch_status"]
          supervisor_name: string
        }
        Update: {
          batch_code?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          factory_id?: string
          id?: string
          line_no?: number
          planned_units?: number
          product_id?: string
          started_at?: string
          status?: Database["public"]["Enums"]["batch_status"]
          supervisor_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "production_batch_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_batch_factory_id_fkey"
            columns: ["factory_id"]
            isOneToOne: false
            referencedRelation: "factory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_batch_factory_id_fkey"
            columns: ["factory_id"]
            isOneToOne: false
            referencedRelation: "v_production_batch_history"
            referencedColumns: ["factory_id"]
          },
          {
            foreignKeyName: "production_batch_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_batch_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_expiring_inventory"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "production_batch_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_low_stock"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "production_batch_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_production_batch_history"
            referencedColumns: ["product_id"]
          },
        ]
      }
      profile: {
        Row: {
          created_at: string
          factory_id: string | null
          full_name: string
          id: string
          retailer_id: string | null
          role: Database["public"]["Enums"]["app_role"]
          supplier_id: string | null
          warehouse_id: string | null
        }
        Insert: {
          created_at?: string
          factory_id?: string | null
          full_name?: string
          id: string
          retailer_id?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          supplier_id?: string | null
          warehouse_id?: string | null
        }
        Update: {
          created_at?: string
          factory_id?: string | null
          full_name?: string
          id?: string
          retailer_id?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          supplier_id?: string | null
          warehouse_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profile_factory_id_fkey"
            columns: ["factory_id"]
            isOneToOne: false
            referencedRelation: "factory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_factory_id_fkey"
            columns: ["factory_id"]
            isOneToOne: false
            referencedRelation: "v_production_batch_history"
            referencedColumns: ["factory_id"]
          },
          {
            foreignKeyName: "profile_retailer_id_fkey"
            columns: ["retailer_id"]
            isOneToOne: false
            referencedRelation: "retailer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_retailer_id_fkey"
            columns: ["retailer_id"]
            isOneToOne: false
            referencedRelation: "v_shipment_tracking"
            referencedColumns: ["retailer_id"]
          },
          {
            foreignKeyName: "profile_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "v_expiring_inventory"
            referencedColumns: ["warehouse_id"]
          },
          {
            foreignKeyName: "profile_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "v_shipment_tracking"
            referencedColumns: ["warehouse_id"]
          },
          {
            foreignKeyName: "profile_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "v_warehouse_inventory_summary"
            referencedColumns: ["warehouse_id"]
          },
          {
            foreignKeyName: "profile_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouse"
            referencedColumns: ["id"]
          },
        ]
      }
      quality_test: {
        Row: {
          created_at: string
          finished_lot_id: string | null
          id: string
          ingredient_lot_id: string | null
          inspector_name: string
          lab_name: string
          lower_limit: number | null
          measured_value: number | null
          notes: string | null
          parameter: string
          recorded_by: string | null
          result: Database["public"]["Enums"]["test_result"]
          test_code: string
          test_type: Database["public"]["Enums"]["test_type"]
          tested_at: string
          unit: string | null
          upper_limit: number | null
        }
        Insert: {
          created_at?: string
          finished_lot_id?: string | null
          id?: string
          ingredient_lot_id?: string | null
          inspector_name: string
          lab_name: string
          lower_limit?: number | null
          measured_value?: number | null
          notes?: string | null
          parameter: string
          recorded_by?: string | null
          result?: Database["public"]["Enums"]["test_result"]
          test_code: string
          test_type: Database["public"]["Enums"]["test_type"]
          tested_at?: string
          unit?: string | null
          upper_limit?: number | null
        }
        Update: {
          created_at?: string
          finished_lot_id?: string | null
          id?: string
          ingredient_lot_id?: string | null
          inspector_name?: string
          lab_name?: string
          lower_limit?: number | null
          measured_value?: number | null
          notes?: string | null
          parameter?: string
          recorded_by?: string | null
          result?: Database["public"]["Enums"]["test_result"]
          test_code?: string
          test_type?: Database["public"]["Enums"]["test_type"]
          tested_at?: string
          unit?: string | null
          upper_limit?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "quality_test_finished_lot_id_fkey"
            columns: ["finished_lot_id"]
            isOneToOne: false
            referencedRelation: "finished_lot"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quality_test_finished_lot_id_fkey"
            columns: ["finished_lot_id"]
            isOneToOne: false
            referencedRelation: "v_expiring_inventory"
            referencedColumns: ["finished_lot_id"]
          },
          {
            foreignKeyName: "quality_test_ingredient_lot_id_fkey"
            columns: ["ingredient_lot_id"]
            isOneToOne: false
            referencedRelation: "ingredient_lot"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quality_test_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      recall: {
        Row: {
          activated_at: string | null
          closed_at: string | null
          description: string
          hazard_type: Database["public"]["Enums"]["hazard_type"]
          id: string
          is_simulation: boolean
          opened_at: string
          opened_by: string | null
          quality_test_id: string | null
          recall_code: string
          severity: Database["public"]["Enums"]["severity_level"]
          source_finished_lot_id: string | null
          source_ingredient_lot_id: string | null
          source_shipment_id: string | null
          status: Database["public"]["Enums"]["recall_status"]
          title: string
        }
        Insert: {
          activated_at?: string | null
          closed_at?: string | null
          description: string
          hazard_type: Database["public"]["Enums"]["hazard_type"]
          id?: string
          is_simulation?: boolean
          opened_at?: string
          opened_by?: string | null
          quality_test_id?: string | null
          recall_code: string
          severity: Database["public"]["Enums"]["severity_level"]
          source_finished_lot_id?: string | null
          source_ingredient_lot_id?: string | null
          source_shipment_id?: string | null
          status?: Database["public"]["Enums"]["recall_status"]
          title: string
        }
        Update: {
          activated_at?: string | null
          closed_at?: string | null
          description?: string
          hazard_type?: Database["public"]["Enums"]["hazard_type"]
          id?: string
          is_simulation?: boolean
          opened_at?: string
          opened_by?: string | null
          quality_test_id?: string | null
          recall_code?: string
          severity?: Database["public"]["Enums"]["severity_level"]
          source_finished_lot_id?: string | null
          source_ingredient_lot_id?: string | null
          source_shipment_id?: string | null
          status?: Database["public"]["Enums"]["recall_status"]
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "recall_opened_by_fkey"
            columns: ["opened_by"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_quality_test_id_fkey"
            columns: ["quality_test_id"]
            isOneToOne: false
            referencedRelation: "quality_test"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_quality_test_id_fkey"
            columns: ["quality_test_id"]
            isOneToOne: false
            referencedRelation: "v_failed_quality_tests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_source_finished_lot_id_fkey"
            columns: ["source_finished_lot_id"]
            isOneToOne: false
            referencedRelation: "finished_lot"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_source_finished_lot_id_fkey"
            columns: ["source_finished_lot_id"]
            isOneToOne: false
            referencedRelation: "v_expiring_inventory"
            referencedColumns: ["finished_lot_id"]
          },
          {
            foreignKeyName: "recall_source_ingredient_lot_id_fkey"
            columns: ["source_ingredient_lot_id"]
            isOneToOne: false
            referencedRelation: "ingredient_lot"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_source_shipment_id_fkey"
            columns: ["source_shipment_id"]
            isOneToOne: false
            referencedRelation: "shipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_source_shipment_id_fkey"
            columns: ["source_shipment_id"]
            isOneToOne: false
            referencedRelation: "v_shipment_tracking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_source_shipment_id_fkey"
            columns: ["source_shipment_id"]
            isOneToOne: false
            referencedRelation: "v_temperature_excursions"
            referencedColumns: ["shipment_id"]
          },
        ]
      }
      recall_lot: {
        Row: {
          action_status: Database["public"]["Enums"]["recall_action_status"]
          added_at: string
          finished_lot_id: string
          recall_id: string
          units_at_recall: number
          units_recovered: number
        }
        Insert: {
          action_status?: Database["public"]["Enums"]["recall_action_status"]
          added_at?: string
          finished_lot_id: string
          recall_id: string
          units_at_recall: number
          units_recovered?: number
        }
        Update: {
          action_status?: Database["public"]["Enums"]["recall_action_status"]
          added_at?: string
          finished_lot_id?: string
          recall_id?: string
          units_at_recall?: number
          units_recovered?: number
        }
        Relationships: [
          {
            foreignKeyName: "recall_lot_finished_lot_id_fkey"
            columns: ["finished_lot_id"]
            isOneToOne: false
            referencedRelation: "finished_lot"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_lot_finished_lot_id_fkey"
            columns: ["finished_lot_id"]
            isOneToOne: false
            referencedRelation: "v_expiring_inventory"
            referencedColumns: ["finished_lot_id"]
          },
          {
            foreignKeyName: "recall_lot_recall_id_fkey"
            columns: ["recall_id"]
            isOneToOne: false
            referencedRelation: "recall"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_lot_recall_id_fkey"
            columns: ["recall_id"]
            isOneToOne: false
            referencedRelation: "v_active_recalls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_lot_recall_id_fkey"
            columns: ["recall_id"]
            isOneToOne: false
            referencedRelation: "v_recall_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      retailer: {
        Row: {
          address: string
          city: string
          contact_email: string
          created_at: string
          id: string
          name: string
          phone: string
          retailer_code: string
          retailer_type: Database["public"]["Enums"]["retailer_type"]
        }
        Insert: {
          address: string
          city: string
          contact_email: string
          created_at?: string
          id?: string
          name: string
          phone: string
          retailer_code: string
          retailer_type: Database["public"]["Enums"]["retailer_type"]
        }
        Update: {
          address?: string
          city?: string
          contact_email?: string
          created_at?: string
          id?: string
          name?: string
          phone?: string
          retailer_code?: string
          retailer_type?: Database["public"]["Enums"]["retailer_type"]
        }
        Relationships: []
      }
      shipment: {
        Row: {
          carrier: string
          created_at: string
          delivered_at: string | null
          dispatched_at: string | null
          expected_arrival_at: string
          id: string
          is_refrigerated: boolean
          max_temp_c: number | null
          min_temp_c: number | null
          origin_warehouse_id: string
          planned_dispatch_at: string
          retailer_id: string
          shipment_code: string
          status: Database["public"]["Enums"]["shipment_status"]
          vehicle_no: string
        }
        Insert: {
          carrier: string
          created_at?: string
          delivered_at?: string | null
          dispatched_at?: string | null
          expected_arrival_at: string
          id?: string
          is_refrigerated?: boolean
          max_temp_c?: number | null
          min_temp_c?: number | null
          origin_warehouse_id: string
          planned_dispatch_at: string
          retailer_id: string
          shipment_code: string
          status?: Database["public"]["Enums"]["shipment_status"]
          vehicle_no: string
        }
        Update: {
          carrier?: string
          created_at?: string
          delivered_at?: string | null
          dispatched_at?: string | null
          expected_arrival_at?: string
          id?: string
          is_refrigerated?: boolean
          max_temp_c?: number | null
          min_temp_c?: number | null
          origin_warehouse_id?: string
          planned_dispatch_at?: string
          retailer_id?: string
          shipment_code?: string
          status?: Database["public"]["Enums"]["shipment_status"]
          vehicle_no?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipment_origin_warehouse_id_fkey"
            columns: ["origin_warehouse_id"]
            isOneToOne: false
            referencedRelation: "v_expiring_inventory"
            referencedColumns: ["warehouse_id"]
          },
          {
            foreignKeyName: "shipment_origin_warehouse_id_fkey"
            columns: ["origin_warehouse_id"]
            isOneToOne: false
            referencedRelation: "v_shipment_tracking"
            referencedColumns: ["warehouse_id"]
          },
          {
            foreignKeyName: "shipment_origin_warehouse_id_fkey"
            columns: ["origin_warehouse_id"]
            isOneToOne: false
            referencedRelation: "v_warehouse_inventory_summary"
            referencedColumns: ["warehouse_id"]
          },
          {
            foreignKeyName: "shipment_origin_warehouse_id_fkey"
            columns: ["origin_warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouse"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipment_retailer_id_fkey"
            columns: ["retailer_id"]
            isOneToOne: false
            referencedRelation: "retailer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipment_retailer_id_fkey"
            columns: ["retailer_id"]
            isOneToOne: false
            referencedRelation: "v_shipment_tracking"
            referencedColumns: ["retailer_id"]
          },
        ]
      }
      shipment_item: {
        Row: {
          finished_lot_id: string
          quantity_units: number
          shipment_id: string
        }
        Insert: {
          finished_lot_id: string
          quantity_units: number
          shipment_id: string
        }
        Update: {
          finished_lot_id?: string
          quantity_units?: number
          shipment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipment_item_finished_lot_id_fkey"
            columns: ["finished_lot_id"]
            isOneToOne: false
            referencedRelation: "finished_lot"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipment_item_finished_lot_id_fkey"
            columns: ["finished_lot_id"]
            isOneToOne: false
            referencedRelation: "v_expiring_inventory"
            referencedColumns: ["finished_lot_id"]
          },
          {
            foreignKeyName: "shipment_item_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipment_item_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "v_shipment_tracking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipment_item_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "v_temperature_excursions"
            referencedColumns: ["shipment_id"]
          },
        ]
      }
      supplier: {
        Row: {
          city: string
          contact_person: string
          created_at: string
          email: string
          gstin: string
          id: string
          name: string
          onboarded_on: string
          phone: string
          status: Database["public"]["Enums"]["supplier_status"]
          supplier_code: string
        }
        Insert: {
          city: string
          contact_person: string
          created_at?: string
          email: string
          gstin: string
          id?: string
          name: string
          onboarded_on?: string
          phone: string
          status?: Database["public"]["Enums"]["supplier_status"]
          supplier_code: string
        }
        Update: {
          city?: string
          contact_person?: string
          created_at?: string
          email?: string
          gstin?: string
          id?: string
          name?: string
          onboarded_on?: string
          phone?: string
          status?: Database["public"]["Enums"]["supplier_status"]
          supplier_code?: string
        }
        Relationships: []
      }
      temperature_reading: {
        Row: {
          latitude: number | null
          longitude: number | null
          recorded_at: string
          shipment_id: string
          temperature_c: number
        }
        Insert: {
          latitude?: number | null
          longitude?: number | null
          recorded_at: string
          shipment_id: string
          temperature_c: number
        }
        Update: {
          latitude?: number | null
          longitude?: number | null
          recorded_at?: string
          shipment_id?: string
          temperature_c?: number
        }
        Relationships: [
          {
            foreignKeyName: "temperature_reading_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "temperature_reading_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "v_shipment_tracking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "temperature_reading_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "v_temperature_excursions"
            referencedColumns: ["shipment_id"]
          },
        ]
      }
      warehouse: {
        Row: {
          capacity_units: number
          city: string
          created_at: string
          id: string
          is_active: boolean
          max_temp_c: number
          min_temp_c: number
          name: string
          storage_type: Database["public"]["Enums"]["storage_condition"]
          warehouse_code: string
        }
        Insert: {
          capacity_units: number
          city: string
          created_at?: string
          id?: string
          is_active?: boolean
          max_temp_c: number
          min_temp_c: number
          name: string
          storage_type: Database["public"]["Enums"]["storage_condition"]
          warehouse_code: string
        }
        Update: {
          capacity_units?: number
          city?: string
          created_at?: string
          id?: string
          is_active?: boolean
          max_temp_c?: number
          min_temp_c?: number
          name?: string
          storage_type?: Database["public"]["Enums"]["storage_condition"]
          warehouse_code?: string
        }
        Relationships: []
      }
    }
    Views: {
      v_active_recalls: {
        Row: {
          activated_at: string | null
          hazard_type: Database["public"]["Enums"]["hazard_type"] | null
          id: string | null
          is_simulation: boolean | null
          lots_affected: number | null
          opened_at: string | null
          recall_code: string | null
          recovery_pct: number | null
          severity: Database["public"]["Enums"]["severity_level"] | null
          source_code: string | null
          source_type: string | null
          status: Database["public"]["Enums"]["recall_status"] | null
          title: string | null
          units_affected: number | null
          units_recovered: number | null
        }
        Relationships: []
      }
      v_dashboard_metrics: {
        Row: {
          active_recalls: number | null
          active_shipments: number | null
          active_suppliers: number | null
          farms: number | null
          finished_lots: number | null
          ingredient_lots: number | null
          production_batches: number | null
          products: number | null
          quality_failures: number | null
          units_in_inventory: number | null
        }
        Relationships: []
      }
      v_expiring_inventory: {
        Row: {
          days_left: number | null
          expiry_date: string | null
          finished_lot_id: string | null
          inventory_id: string | null
          inventory_status:
            | Database["public"]["Enums"]["inventory_status"]
            | null
          lot_code: string | null
          product_id: string | null
          product_name: string | null
          quantity_on_hand: number | null
          urgency: string | null
          warehouse_id: string | null
          warehouse_name: string | null
        }
        Relationships: []
      }
      v_failed_quality_tests: {
        Row: {
          id: string | null
          inspector_name: string | null
          lab_name: string | null
          linked_recall: string | null
          lower_limit: number | null
          measured_value: number | null
          parameter: string | null
          subject_code: string | null
          subject_name: string | null
          subject_type: string | null
          supplier_name: string | null
          test_code: string | null
          test_type: Database["public"]["Enums"]["test_type"] | null
          tested_at: string | null
          unit: string | null
          upper_limit: number | null
        }
        Relationships: []
      }
      v_inventory_ledger_mismatch: {
        Row: {
          id: string | null
          ledger_sum: number | null
          quantity_on_hand: number | null
        }
        Relationships: []
      }
      v_low_stock: {
        Row: {
          min_stock_units: number | null
          name: string | null
          product_id: string | null
          saleable_units: number | null
          sku: string | null
        }
        Relationships: []
      }
      v_production_batch_history: {
        Row: {
          batch_code: string | null
          category: Database["public"]["Enums"]["product_category"] | null
          completed_at: string | null
          factory_id: string | null
          factory_name: string | null
          finished_lots: number | null
          id: string | null
          input_lots: number | null
          line_no: number | null
          planned_units: number | null
          produced_units: number | null
          product_id: string | null
          product_name: string | null
          sku: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["batch_status"] | null
          supervisor_name: string | null
          yield_pct: number | null
        }
        Relationships: []
      }
      v_recall_summary: {
        Row: {
          activated_at: string | null
          closed_at: string | null
          hazard_type: Database["public"]["Enums"]["hazard_type"] | null
          id: string | null
          is_simulation: boolean | null
          lots_affected: number | null
          opened_at: string | null
          recall_code: string | null
          severity: Database["public"]["Enums"]["severity_level"] | null
          status: Database["public"]["Enums"]["recall_status"] | null
          title: string | null
          units_affected: number | null
          units_recovered: number | null
        }
        Relationships: []
      }
      v_shipment_tracking: {
        Row: {
          carrier: string | null
          delivered_at: string | null
          destination_city: string | null
          dispatched_at: string | null
          expected_arrival_at: string | null
          has_temperature_excursion: boolean | null
          id: string | null
          is_late: boolean | null
          is_refrigerated: boolean | null
          lots: number | null
          max_temp_c: number | null
          min_temp_c: number | null
          origin_city: string | null
          planned_dispatch_at: string | null
          retailer_id: string | null
          retailer_name: string | null
          shipment_code: string | null
          status: Database["public"]["Enums"]["shipment_status"] | null
          units: number | null
          vehicle_no: string | null
          warehouse_id: string | null
          warehouse_name: string | null
        }
        Relationships: []
      }
      v_supplier_performance: {
        Row: {
          delay_penalty: number | null
          delivered_lots: number | null
          discrepancy_penalty: number | null
          failed_tests: number | null
          incident_penalty: number | null
          incidents: number | null
          late_deliveries: number | null
          lots: number | null
          qty_discrepancy_pct: number | null
          quality_penalty: number | null
          rejected_lots: number | null
          rejection_penalty: number | null
          score: number | null
          supplier_code: string | null
          supplier_id: string | null
          supplier_name: string | null
          tests: number | null
        }
        Relationships: []
      }
      v_temperature_excursions: {
        Row: {
          breach_readings: number | null
          first_breach_at: string | null
          last_breach_at: string | null
          lowest_temp_c: number | null
          max_temp_c: number | null
          min_temp_c: number | null
          peak_temp_c: number | null
          shipment_code: string | null
          shipment_id: string | null
        }
        Relationships: []
      }
      v_warehouse_inventory_summary: {
        Row: {
          capacity_units: number | null
          city: string | null
          lots_in_stock: number | null
          name: string | null
          storage_type: Database["public"]["Enums"]["storage_condition"] | null
          units_available: number | null
          units_expired: number | null
          units_on_hand: number | null
          units_on_hold: number | null
          units_quarantined: number | null
          utilisation_pct: number | null
          warehouse_code: string | null
          warehouse_id: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      adjust_inventory: {
        Args: {
          p_delta: number
          p_inventory_id: string
          p_reason: string
          p_type?: Database["public"]["Enums"]["movement_type"]
        }
        Returns: undefined
      }
      allocate_fefo: {
        Args: { p_product_id: string; p_units: number; p_warehouse_id: string }
        Returns: {
          allocated_units: number
          available_units: number
          expiry_date: string
          finished_lot_id: string
          lot_code: string
        }[]
      }
      batch_reconciliation: { Args: { p_batch_id: string }; Returns: Json }
      close_recall: {
        Args: {
          p_outcome: Database["public"]["Enums"]["recall_status"]
          p_recall_id: string
        }
        Returns: undefined
      }
      confirm_recall: { Args: { p_recall_id: string }; Returns: number }
      create_production_batch: {
        Args: {
          p_batch_code?: string
          p_factory_id: string
          p_inputs: Json
          p_line_no?: number
          p_planned_units: number
          p_product_id: string
          p_supervisor: string
        }
        Returns: string
      }
      create_shipment: {
        Args: {
          p_carrier: string
          p_expected_arrival_at: string
          p_is_refrigerated?: boolean
          p_items: Json
          p_max_temp_c?: number
          p_min_temp_c?: number
          p_origin_warehouse_id: string
          p_planned_dispatch_at: string
          p_retailer_id: string
          p_vehicle_no: string
        }
        Returns: string
      }
      dashboard_production_trend: {
        Args: { p_from: string; p_to?: string }
        Returns: {
          batches: number
          category: Database["public"]["Enums"]["product_category"]
          period: string
          units: number
        }[]
      }
      dashboard_quality_trend: {
        Args: { p_from: string; p_to?: string }
        Returns: {
          failures: number
          finished_failures: number
          ingredient_failures: number
          period: string
          tests: number
        }[]
      }
      dashboard_shipment_trend: {
        Args: { p_from: string; p_to?: string }
        Returns: {
          delivered_late: number
          delivered_on_time: number
          dispatched: number
          period: string
          units: number
        }[]
      }
      dispatch_shipment: { Args: { p_shipment_id: string }; Returns: undefined }
      expiring_lots: {
        Args: { p_days?: number }
        Returns: {
          days_left: number
          expiry_date: string
          finished_lot_id: string
          lot_code: string
          product_name: string
          quantity_on_hand: number
          warehouse_name: string
        }[]
      }
      ingredient_lot_remaining: { Args: { p_lot_id: string }; Returns: number }
      inventory_by_product: {
        Args: never
        Returns: {
          available: number
          expiring_14d: number
          min_stock_units: number
          name: string
          on_hold: number
          product_id: string
          quarantined: number
          sku: string
        }[]
      }
      lot_available_units: {
        Args: { p_finished_lot_id: string; p_warehouse_id: string }
        Returns: number
      }
      lot_risk_scores: {
        Args: never
        Returns: {
          factors: Json
          ingredient: string
          lot_code: string
          lot_id: string
          p_fail: number
          received_date: string
          risk_band: string
          status: Database["public"]["Enums"]["ingredient_lot_status"]
          supplier: string
          supplier_id: string
        }[]
      }
      next_code: { Args: { p_prefix: string }; Returns: string }
      open_recall_investigation: {
        Args: {
          p_description: string
          p_hazard: Database["public"]["Enums"]["hazard_type"]
          p_is_simulation?: boolean
          p_quality_test_id?: string
          p_severity: Database["public"]["Enums"]["severity_level"]
          p_source_id: string
          p_source_type: string
          p_title: string
        }
        Returns: string
      }
      public_network: { Args: never; Returns: Json }
      public_sample_passports: { Args: never; Returns: Json }
      public_stats: { Args: never; Returns: Json }
      public_supply_network: { Args: never; Returns: Json }
      recall_affected_lots: {
        Args: { p_source_id: string; p_source_type: string }
        Returns: {
          finished_lot_id: string
          units_scope: number
        }[]
      }
      recall_impact: {
        Args: { p_source_id: string; p_source_type: string }
        Returns: Json
      }
      receive_ingredient_lot: {
        Args: {
          p_accept: boolean
          p_lot_id: string
          p_quantity: number
          p_received_date: string
        }
        Returns: undefined
      }
      recent_activity: {
        Args: { p_limit?: number }
        Returns: {
          at: string
          detail: string
          kind: string
          ref_id: string
          ref_type: string
          title: string
        }[]
      }
      record_recall_recovery: {
        Args: {
          p_finished_lot_id: string
          p_recall_id: string
          p_units: number
        }
        Returns: undefined
      }
      register_finished_lot: {
        Args: {
          p_batch_id: string
          p_expiry_date?: string
          p_lot_code?: string
          p_packaged_on?: string
          p_units: number
          p_warehouse_id: string
        }
        Returns: string
      }
      release_finished_lot: {
        Args: { p_finished_lot_id: string }
        Returns: undefined
      }
      reset_demo_data: { Args: never; Returns: Json }
      risk_model_stats: { Args: never; Returns: Json }
      supplier_risk: {
        Args: never
        Returns: {
          lots: number
          mean_p_fail: number
          supplier: string
          supplier_id: string
        }[]
      }
      supplier_scorecard: {
        Args: never
        Returns: {
          delay_penalty: number
          delivered_lots: number
          discrepancy_penalty: number
          failed_tests: number
          incident_penalty: number
          incidents: number
          late_deliveries: number
          lots: number
          qty_discrepancy_pct: number
          quality_penalty: number
          rejected_lots: number
          rejection_penalty: number
          score: number
          supplier_code: string
          supplier_id: string
          supplier_name: string
          tests: number
        }[]
      }
      supply_network: { Args: never; Returns: Json }
      trace_backward: { Args: { p_finished_lot_id: string }; Returns: Json }
      trace_forward: { Args: { p_ingredient_lot_id: string }; Returns: Json }
      trace_search: {
        Args: { p_query: string }
        Returns: {
          code: string
          id: string
          kind: string
          label: string
        }[]
      }
      transfer_inventory: {
        Args: {
          p_finished_lot_id: string
          p_from_warehouse: string
          p_reason?: string
          p_to_warehouse: string
          p_units: number
        }
        Returns: undefined
      }
      update_shipment_status: {
        Args: {
          p_at?: string
          p_shipment_id: string
          p_status: Database["public"]["Enums"]["shipment_status"]
        }
        Returns: undefined
      }
      verify_product: { Args: { p_qr_token: string }; Returns: Json }
    }
    Enums: {
      app_role:
        | "super_admin"
        | "supplier"
        | "manufacturer"
        | "warehouse_manager"
        | "retailer"
        | "quality_inspector"
      batch_status:
        | "planned"
        | "in_progress"
        | "completed"
        | "on_hold"
        | "rejected"
      farm_certification: "organic" | "gap" | "conventional"
      finished_lot_status: "released" | "on_hold" | "quarantined" | "recalled"
      hazard_type:
        | "microbial"
        | "chemical"
        | "allergen"
        | "physical"
        | "temperature_abuse"
        | "foreign_matter"
        | "labelling"
      ingredient_category:
        | "grain"
        | "pulse"
        | "spice"
        | "dairy"
        | "oil"
        | "produce"
        | "sweetener"
        | "additive"
      ingredient_lot_status: "pending" | "accepted" | "quarantined" | "rejected"
      inventory_status: "available" | "quarantined" | "hold"
      measure_unit: "kg" | "l"
      movement_type:
        | "receipt"
        | "dispatch"
        | "transfer_in"
        | "transfer_out"
        | "adjustment"
        | "damage"
        | "recall_return"
      net_unit: "g" | "ml"
      product_category:
        | "snacks"
        | "beverages"
        | "dairy"
        | "ready_meals"
        | "staples"
        | "condiments"
        | "bakery"
      recall_action_status: "pending" | "quarantined" | "recovered"
      recall_status: "investigating" | "active" | "completed" | "cancelled"
      retailer_type: "supermarket" | "kirana" | "ecommerce" | "horeca"
      severity_level: "low" | "medium" | "high" | "critical"
      shipment_status:
        | "planned"
        | "in_transit"
        | "delivered"
        | "delayed"
        | "cancelled"
      storage_condition: "ambient" | "chilled" | "frozen"
      supplier_status: "active" | "suspended"
      test_result: "pending" | "pass" | "fail"
      test_type:
        | "microbial"
        | "chemical"
        | "allergen"
        | "physical"
        | "sensory"
        | "moisture"
        | "temperature"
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
      app_role: [
        "super_admin",
        "supplier",
        "manufacturer",
        "warehouse_manager",
        "retailer",
        "quality_inspector",
      ],
      batch_status: [
        "planned",
        "in_progress",
        "completed",
        "on_hold",
        "rejected",
      ],
      farm_certification: ["organic", "gap", "conventional"],
      finished_lot_status: ["released", "on_hold", "quarantined", "recalled"],
      hazard_type: [
        "microbial",
        "chemical",
        "allergen",
        "physical",
        "temperature_abuse",
        "foreign_matter",
        "labelling",
      ],
      ingredient_category: [
        "grain",
        "pulse",
        "spice",
        "dairy",
        "oil",
        "produce",
        "sweetener",
        "additive",
      ],
      ingredient_lot_status: ["pending", "accepted", "quarantined", "rejected"],
      inventory_status: ["available", "quarantined", "hold"],
      measure_unit: ["kg", "l"],
      movement_type: [
        "receipt",
        "dispatch",
        "transfer_in",
        "transfer_out",
        "adjustment",
        "damage",
        "recall_return",
      ],
      net_unit: ["g", "ml"],
      product_category: [
        "snacks",
        "beverages",
        "dairy",
        "ready_meals",
        "staples",
        "condiments",
        "bakery",
      ],
      recall_action_status: ["pending", "quarantined", "recovered"],
      recall_status: ["investigating", "active", "completed", "cancelled"],
      retailer_type: ["supermarket", "kirana", "ecommerce", "horeca"],
      severity_level: ["low", "medium", "high", "critical"],
      shipment_status: [
        "planned",
        "in_transit",
        "delivered",
        "delayed",
        "cancelled",
      ],
      storage_condition: ["ambient", "chilled", "frozen"],
      supplier_status: ["active", "suspended"],
      test_result: ["pending", "pass", "fail"],
      test_type: [
        "microbial",
        "chemical",
        "allergen",
        "physical",
        "sensory",
        "moisture",
        "temperature",
      ],
    },
  },
} as const
