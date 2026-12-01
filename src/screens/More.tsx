import { Link } from 'react-router-dom';
import { Icon, Page } from '../ui';

/**
 * The phone's third tab. The phone is for doing, so its tab bar holds only
 * Today and Timer; the places for setting up and looking back are one tap
 * further in, here (docs/plans/design-review.md, step 2). On a wide window
 * the tab rail still lists them all, so this page is rarely seen there.
 */
const PLACES = [
  { to: '/plan', label: 'Plan', icon: Icon.plan },
  { to: '/review', label: 'Review', icon: Icon.chart },
  { to: '/library', label: 'Library', icon: Icon.library },
  { to: '/settings', label: 'Settings', icon: Icon.settings },
];

export default function More() {
  return (
    <Page title="More">
      <nav className="list more-list" aria-label="More">
        {PLACES.map((p) => (
          <Link key={p.to} to={p.to}>
            {p.icon}
            <span className="grow">{p.label}</span>
            <span className="chev">{Icon.chevRight}</span>
          </Link>
        ))}
      </nav>
    </Page>
  );
}
