/** "admin@x listing approved car #12" from an activity-log entry. */
export function activityText(entry) {
  const verb = entry.action.split('.').pop().replaceAll('_', ' ');
  return `${entry.actor_email ?? 'System'} ${verb} ${entry.target_type} #${entry.target_id ?? ''}`.trim();
}

/** Moderation actions available per status (spec ADM-05). */
export function moderationActions(car) {
  if (car.is_deleted) return [];
  const list = [];
  if (car.status === 'pending') list.push('approve', 'reject');
  if (car.status === 'active') list.push('feature', 'deactivate');
  list.push('remove');
  return list;
}
