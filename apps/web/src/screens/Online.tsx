import { rooms } from '../online.ts';
import { FindGame } from './FindGame.tsx';
import { OnlineMatch } from './OnlineMatch.tsx';
import { RoomScreens } from './Rooms.tsx';

/** Go's online rooms. */
export const Online = ({ code }: { code?: string }) => <RoomScreens code={code} place={{ rooms, home: 'go', route: 'online', newRoute: 'online-new', Match: OnlineMatch, more: <FindGame game="go" take={rooms.take} /> }} />;
