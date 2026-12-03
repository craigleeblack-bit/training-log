import type { ReactNode } from 'react';
import type { Routine } from '../db/schema';
import { activityOf, spaceIconOf } from '../lib/activities';
import { displayColour } from '../lib/colours';
import { spaceShown, type SpaceRoutines } from '../lib/routinesBySpace';
import { ActivityIcon, SpaceIcon } from '../icons';
import { Icon } from '../ui';

/**
 * Choose a routine, spaces first: the spaces, then one space's routines with a way back. Used in
 * Today's "+" and Plan's day "+". The sheet keeps which space is open, so it can hide its other rows.
 */
export function RoutinesBySpace({
  groups,
  openId,
  onOpen,
  onPick,
  sub,
  pickIcon = Icon.chevRight,
  disabled,
  empty = 'No routines yet.',
  foot,
}: {
  groups: SpaceRoutines[];
  openId: string | undefined;
  /** A space was tapped; undefined goes back to the spaces. */
  onOpen: (spaceId: string | undefined) => void;
  onPick: (r: Routine) => void;
  /** A second line under a routine's name. */
  sub?: (r: Routine) => string;
  pickIcon?: ReactNode;
  disabled?: boolean;
  /** What to say for a space with nothing to choose. */
  empty?: string;
  /** Goes at the end of one space's routines, inside the list. */
  foot?: (g: SpaceRoutines) => ReactNode;
}) {
  const shown = spaceShown(groups, openId);
  if (!groups.length) return <div className="card flush"><div className="empty">{empty}</div></div>;

  if (!shown) {
    return (
      <div className="card flush">
        {groups.map(({ space, routines }) => (
          <button key={space.id} className="row" style={{ ['--space' as string]: displayColour(space.color) }} onClick={() => onOpen(space.id)}>
            <span className="space-ico">{SpaceIcon[spaceIconOf(space)]}</span>
            <div className="grow">
              <div className="title">{space.name}</div>
              <div className="sub">{routines.length === 1 ? '1 routine' : `${routines.length} routines`}</div>
            </div>
            {Icon.chevRight}
          </button>
        ))}
      </div>
    );
  }

  const { space, routines } = shown;
  return (
    <>
      {groups.length > 1 && (
        <button type="button" className="btn small ghost back-to" onClick={() => onOpen(undefined)}>
          {Icon.back} All spaces
        </button>
      )}
      <div className="card flush" style={{ ['--space' as string]: displayColour(space.color) }}>
        {routines.map((r) => (
          <button key={r.id} className="row" disabled={disabled} onClick={() => onPick(r)}>
            <span className="space-ico">{ActivityIcon[activityOf(undefined, r, { space: space.name })]}</span>
            <div className="grow">
              <div className="title">{r.name}</div>
              {sub && <div className="sub">{sub(r)}</div>}
            </div>
            {pickIcon}
          </button>
        ))}
        {!routines.length && <div className="empty">{empty}</div>}
        {foot?.(shown)}
      </div>
    </>
  );
}
