import { Controller, Get, Header } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/auth.decorators';
import { SitemapService } from './sitemap.service';

/**
 * Everything public, for the site's sitemap.xml (Next builds the URLs; this only lists slugs and dates).
 * Same visibility rules as the public endpoints: drafts, reviews and future posts never appear.
 */
@ApiTags('site')
@Public()
@Controller('sitemap')
export class SitemapController {
  constructor(private sitemapService: SitemapService) {}

  @Get()
  @Header('Cache-Control', 'public, max-age=300')
  sitemap() {
    return this.sitemapService.sitemap();
  }
}
