import type { Command, Refusal, RoomView } from '@go-sensei/online';
import type { Color, GameConfig } from '@go-sensei/rules';
import { roomsOf, type Connection as RoomConnection } from './rooms.ts';

/** Go's rooms. */
export const rooms = roomsOf<RoomView, Command, Refusal>({ key: 'go-sensei-rooms', path: '/rooms', route: 'online' });

export type Connection = RoomConnection<RoomView, Command, Refusal>;
export const createRoom = (config: GameConfig, color: Color, open: boolean) => rooms.create({ config, color, open });
