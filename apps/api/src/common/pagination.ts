import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

/** Evita desplazamientos absurdos que la base rechaza con un error 500. */
export const MAX_PAGE = 100_000;

export class PaginationQuery {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE)
  page: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 10;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
