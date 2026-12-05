import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useColors } from '@/hooks/use-theme-color';
import type { MobotToolCall } from '@/services/mobot';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

const TOOL_LABELS: Record<string, { running: string; done: string }> = {
  search_technical_docs: { running: 'Mobot cherche dans la documentation…', done: 'Documentation consultée' },
  search_folders: { running: 'Mobot cherche les dossiers…', done: 'Dossiers recherchés' },
  get_folder: { running: 'Mobot ouvre le dossier…', done: 'Dossier consulté' },
  search_contacts: { running: 'Mobot cherche les contacts…', done: 'Contacts recherchés' },
  list_recent_leads: { running: 'Mobot regarde les leads récents…', done: 'Leads consultés' },
  list_unpaid_invoices: { running: 'Mobot regarde les impayés…', done: 'Impayés consultés' },
  list_upcoming_interventions: { running: 'Mobot regarde le planning…', done: 'Planning consulté' },
  get_folder_notes: { running: 'Mobot lit les notes du dossier…', done: 'Notes lues' },
  get_folder_history: { running: "Mobot parcourt l'historique…", done: 'Historique consulté' },
  get_folder_emails: { running: 'Mobot lit les emails du dossier…', done: 'Emails lus' },
  list_folder_files: { running: 'Mobot liste les documents…', done: 'Documents listés' },
  read_folder_file: { running: 'Mobot ouvre le document…', done: 'Document lu' },
  get_revenue_stats: { running: 'Mobot calcule les statistiques…', done: 'Statistiques calculées' },
};

const UNKNOWN_TOOL = { running: 'Mobot consulte Backbone…', done: 'Backbone consulté' };

export function toolCallLabel(call: MobotToolCall): string {
  const labels = TOOL_LABELS[call.name] ?? UNKNOWN_TOOL;
  if (call.status === 'running') return labels.running;
  if (call.status !== 'success') return `${labels.done} · consultation impossible`;
  if (call.resultCount === undefined) return labels.done;
  if (call.resultCount === 0) return `${labels.done} · aucun résultat`;
  return `${labels.done} · ${call.resultCount} résultat${call.resultCount > 1 ? 's' : ''}`;
}

export function ToolCallList({ calls }: { calls: MobotToolCall[] }) {
  const colors = useColors();
  if (calls.length === 0) return null;

  return (
    <View style={styles.list}>
      {calls.map((call) => (
        <View key={call.id} style={styles.row}>
          <View style={styles.icon}>
            {call.status === 'running' ? (
              <ActivityIndicator size="small" color={colors.mutedForeground} style={styles.spinner} />
            ) : (
              <IconSymbol
                size={14}
                name={call.status === 'success' ? 'checkmark' : 'exclamationmark.circle'}
                color={colors.mutedForeground}
              />
            )}
          </View>
          <ThemedText type="caption" style={styles.label}>
            {toolCallLabel(call)}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { width: 14, height: 16, alignItems: 'center', justifyContent: 'center' },
  spinner: { transform: [{ scale: 0.7 }] },
  label: { flex: 1 },
});
