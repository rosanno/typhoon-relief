export interface Center {
  id: number;
  name: string;
  barangay: string;
  address: string | null;
  contact: string | null;
  lat: number;
  lng: number;
  capacity: number;
  occupancy: number;
  status: 'open' | 'closed';
}

export interface Member {
  id: number;
  code: string;
  full_name: string;
  birthdate: string | null;
  sex: 'F' | 'M' | null;
  is_pwd: boolean;
  is_pregnant: boolean;
  is_senior: boolean;
  is_infant: boolean;
  is_vulnerable: boolean;
  notes: string | null;
}

export interface Household {
  id: number;
  code: string;
  head_name: string;
  barangay: string;
  address: string | null;
  contact: string | null;
  size: number;
  vulnerable_count: number;
  members: Member[];
}

export interface ResidentRow extends Omit<Member, 'id'> {
  id: number;
  head_name: string;
  barangay: string;
  household_code: string;
  center_name: string | null;
}

export interface Occupant {
  id: number;
  checked_in_at: string;
  code: string;
  full_name: string;
  head_name: string;
  is_vulnerable: boolean;
  is_senior: boolean;
  is_infant: boolean;
  is_pwd: boolean;
  is_pregnant: boolean;
}

export interface Distribution {
  id: number;
  item: string;
  quantity: number;
  round: string;
  distributed_at: string;
  household_code: string;
  head_name: string;
  barangay: string;
  center_name: string | null;
}

export interface Summary {
  totals: {
    households: number;
    residents: number;
    vulnerable: number;
    seniors: number;
    pwd: number;
    pregnant: number;
    infants: number;
    evacuees_now: number;
    households_served: number;
    items_distributed: number;
  };
  centers: Center[];
  by_item: { item: string; quantity: number; households: number }[];
}
