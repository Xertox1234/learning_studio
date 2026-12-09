/**
 * Frame for every forum page in this app.
 *
 * Host adapter (not from plant_id_community, whose AppShell does this job).
 * It gives the forum pages the three things they expect from their host:
 *   - the `.forum-root` class that scopes the forum's styling (forum.css);
 *   - the screen-reader announcer and unread-count providers;
 *   - the right-hand rail that pages fill through <RailSlot>, shown on wide
 *     screens only.
 */
import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { AnnouncerProvider } from './contexts/AnnouncerContext';
import { UnreadNotificationsProvider } from './contexts/UnreadNotificationsContext';
import { RAIL_CONTAINER_ID } from './components/layout/RailSlot';
import LoadingSpinner from './components/ui/LoadingSpinner';

export default function ForumLayout() {
  return (
    <AnnouncerProvider>
      <UnreadNotificationsProvider>
        <div className="forum-root mx-auto flex w-full max-w-7xl bg-ground">
          <div className="min-w-0 flex-1">
            <Suspense
              fallback={
                <div className="flex justify-center py-24">
                  <LoadingSpinner />
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </div>
          {/* Empty until a page portals its modules in; hidden below `xl`,
              where RailSlot does not mount them at all. `app-rail` hides it
              while it is empty (forum.css), so a page without modules gets
              the full width. */}
          <aside
            id={RAIL_CONTAINER_ID}
            aria-label="Forum sidebar"
            className="app-rail hidden w-[300px] flex-none flex-col gap-4 py-8 pr-8 xl:flex"
          />
        </div>
      </UnreadNotificationsProvider>
    </AnnouncerProvider>
  );
}
