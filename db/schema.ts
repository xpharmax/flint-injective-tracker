export interface WalletMonitorState {
  wallet: string;
  initialized: number;
  seen_hashes: string;
  updated_at: string;
}

export interface WalletMonitorTransaction {
  wallet: string;
  hash: string;
  height: number;
  status: 'pending' | 'sent';
  lease_until: number;
  attempts: number;
  discovered_at: string;
  notified_at: string | null;
}
