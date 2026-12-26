import { rooms } from '../online.ts';
import { OnlineMatch } from './OnlineMatch.tsx';
import { RoomScreens } from './Rooms.tsx';

/** Go's online rooms. */
export const Online = ({ code }: { code?: string }) => <RoomScreens code={code} place={{ rooms, home: 'go', route: 'online', newRoute: 'online-new', Match: OnlineMatch }} />;
