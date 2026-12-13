import { useStoredValue } from '../../../shared/store/useStoredValue'
import { STATISTICS_KEY, parseStatistics } from '../storage/statistics'

export function useStatistics() {
  return useStoredValue(STATISTICS_KEY, parseStatistics)
}
