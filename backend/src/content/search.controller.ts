import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/auth.decorators';
import { SearchService } from './search.service';

/** Site-wide search box: up to 5 hits per kind. */
@ApiTags('search')
@Public()
@Controller('search')
export class SearchController {
  constructor(private searchService: SearchService) {}

  @Get()
  search(@Query('q') raw?: string) {
    return this.searchService.search(raw);
  }
}
