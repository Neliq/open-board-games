export type PlayerId = string;
export type EntityId = string;
export type ZoneId = string;

export interface Entity<P = Record<string, unknown>> {
  id: EntityId;
  type: string;
  owner?: PlayerId;
  props: P;
}

export type Visibility = 'public' | 'owner' | 'hidden';

/** ordered: index 0 = bottom */
export interface Zone {
  id: ZoneId;
  ordered: boolean;
  visibility: Visibility;
  owner?: PlayerId;
  entities: EntityId[];
}

export interface Table {
  entities: Record<EntityId, Entity>;
  zones: Record<ZoneId, Zone>;
}

export type Position = 'top' | 'bottom' | number;
