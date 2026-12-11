import { Module } from "@nestjs/common";
import { MetadataModule } from "../metadata/metadata.module";
import { EpisodeSyncService } from "./episode-sync.service";
import { IdentificationService } from "./identification.service";
import { MediaService } from "./media.service";
import { PendingIdentificationService } from "./pending-identification.service";

@Module({
  imports: [MetadataModule],
  providers: [MediaService, EpisodeSyncService, IdentificationService, PendingIdentificationService],
  exports: [MediaService, EpisodeSyncService, IdentificationService, PendingIdentificationService],
})
export class MediaModule {}
