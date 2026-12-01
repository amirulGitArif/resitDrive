import { ReceiptRepository } from '../../../database/repositories';
import { useFocusData } from '../../../hooks/useFocusData';
import { useSyncStore } from '../../../store/syncStore';
import { getCurrentTaxYear } from '../../../utils/date';

export function useHomeData() {
  const version = useSyncStore(st => st.version);
  return useFocusData(async () => {
    const taxYear = getCurrentTaxYear();
    const [stats, recent] = await Promise.all([
      ReceiptRepository.getStats(taxYear),
      ReceiptRepository.getRecent(5),
    ]);
    return { stats, recent };
  }, version);
}
