/** Which actions a listing in each status offers (spec LST-04). */
export function actionsFor(car) {
  switch (car.status) {
    case 'draft':
      return { primary: ['Continue', `/sell-car/${car.id}`], buttons: ['delete'] };
    case 'pending':
      return { primary: ['Edit', `/sell-car/${car.id}`], buttons: ['delete'] };
    case 'active':
      return { primary: ['Edit', `/sell-car/${car.id}`], buttons: ['deactivate', 'sold', 'delete'] };
    case 'inactive':
      return {
        primary: ['Edit', `/sell-car/${car.id}`],
        buttons: [...(car.admin_note ? [] : ['reactivate']), 'sold', 'delete'],
      };
    case 'rejected':
      return { primary: ['Edit & resubmit', `/sell-car/${car.id}`], buttons: ['delete'] };
    default:
      return { primary: null, buttons: [] };
  }
}
