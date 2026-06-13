export type KycStatus = 'pending' | 'in_review' | 'approved' | 'rejected';

export function mapDiditStatus(diditStatus: string): KycStatus {
  switch (diditStatus) {
    case 'Approved':
      return 'approved';
    case 'Declined':
    case 'Expired':
    case 'Kyc Expired':
      return 'rejected';
    case 'In Review':
      return 'in_review';
    default:
      return 'pending';
  }
}
