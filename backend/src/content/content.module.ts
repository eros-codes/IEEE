import { Module } from '@nestjs/common';
import { ArticlesController } from './articles.controller';
import { ArticlesService } from './articles.service';
import { ContactController } from './contact.controller';
import { ContactService } from './contact.service';
import { AdminGalleryController, PublicGalleryController } from './gallery.controller';
import { AdminGalleryService, GalleryService, PublicGalleryService } from './gallery.service';
import { AdminPostsController, PublicPostsController } from './posts.controller';
import { AdminPostsService, PostsService, PublicPostsService } from './posts.service';
import { AdminPublicationsController, PublicPublicationsController } from './publications.controller';
import { AdminPublicationsService, PublicPublicationsService } from './publications.service';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';
import { AdminSiteController, PublicSiteController } from './site.controller';
import { AdminSiteService, PublicSiteService } from './site.service';
import { UploadsController } from './uploads.controller';

@Module({
  providers: [
    AdminGalleryService,
    PublicGalleryService,
    AdminPostsService,
    PublicPostsService,
    AdminPublicationsService,
    PublicPublicationsService,
    AdminSiteService,
    PublicSiteService,
    ContactService,
    SearchService,
    PostsService,
    GalleryService,
    ArticlesService,
  ],
  controllers: [
    UploadsController,
    PublicPostsController,
    AdminPostsController,
    PublicPublicationsController,
    AdminPublicationsController,
    PublicGalleryController,
    AdminGalleryController,
    PublicSiteController,
    AdminSiteController,
    ContactController,
    SearchController,
    ArticlesController,
  ],
  exports: [PostsService],
})
export class ContentModule {}
