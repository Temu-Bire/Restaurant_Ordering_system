export interface User { id: string; email: string; role: string; branchId?: string; }
export interface Food { id: string; name: string; price: number; imageUrl?: string; isAvailable: boolean; }
export interface Order { id: string; status: string; total: number; items: any[]; }
