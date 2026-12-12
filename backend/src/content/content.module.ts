import { Module } from '@nestjs/common';
import { ContactController } from './contact.controller';
import { AdminGalleryController, PublicGalleryController } from './gallery.controller';
import { GalleryService } from './gallery.service';
import { AdminPostsController, PublicPostsController } from './posts.controller';
import { PostsService } from './posts.service';
import { AdminPublicationsController, PublicPublicationsController } from './publications.controller';
import { SearchController } from './search.controller';
import { AdminSiteController, PublicSiteController } from './site.controller';
import { UploadsController } from './uploads.controller';

@Module({
  providers: [PostsService, GalleryService],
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
  ],
  exports: [PostsService],
})
export class ContentModule {}
