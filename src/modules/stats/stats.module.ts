import { Module } from "@nestjs/common";
import { ActivityModule } from "../activity/activity.module";
import { StatsService } from "./stats.service";
import { WrappedService } from "./wrapped.service";
import { TvRewatchService } from "./tv-rewatch.service";

@Module({
  imports: [ActivityModule],
  providers: [StatsService, WrappedService, TvRewatchService],
  exports: [StatsService, WrappedService, TvRewatchService],
})
export class StatsModule { }