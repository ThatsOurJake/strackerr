import { Controller, Get, Param, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { AppCacheService } from "../../infrastructure/cache/app-cache.service";
import { CacheKeys } from "../../infrastructure/cache/cache-keys";
import type { AuthenticatedUser } from "../../modules/auth/authenticated-user.interface";
import { CurrentUser } from "../../modules/auth/decorators/current-user.decorator";
import { JwtAuthGuard } from "../../modules/auth/guards/jwt-auth.guard";
import { WrappedService } from "../../modules/stats/wrapped.service";
import { buildWrappedIndexViewModel, buildWrappedViewModel } from "../wrapped-view-model";

const CURRENT_YEAR_TTL = 900;
const PAST_YEAR_TTL = 86_400;

@Controller("wrapped")
@UseGuards(JwtAuthGuard)
export class WrappedController {
  constructor(
    private readonly wrappedService: WrappedService,
    private readonly cacheService: AppCacheService,
  ) { }

  @Get()
  async index(
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
  ) {
    const title = "Your Wraps";
    const cacheKey = CacheKeys.wrappedIndex(user.userId);
    const cached = await this.cacheService.get<Record<string, unknown>>(cacheKey);
    if (cached) {
      return response.render("wrapped-index", { title, ...cached });
    }

    const overviews = await this.wrappedService.yearOverviews(user.userId);
    const model = buildWrappedIndexViewModel(overviews);
    await this.cacheService.set(cacheKey, model, CURRENT_YEAR_TTL, user.userId);
    return response.render("wrapped-index", { title, ...model });
  }

  @Get(":year")
  async wrapped(
    @Param("year") requestedYear: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
  ) {
    if (!/^\d{4}$/.test(requestedYear)) {
      return response.redirect("/wrapped");
    }

    const now = new Date();
    const year = Number(requestedYear);
    const isCurrentYear = year === now.getFullYear();
    if (year > now.getFullYear() || (isCurrentYear && !WrappedService.isWrappedSeason(now))) {
      return response.redirect("/wrapped");
    }

    const title = `${year} Wrapped`;
    const cacheKey = CacheKeys.wrapped(user.userId, year);
    const cached = await this.cacheService.get<Record<string, unknown>>(cacheKey);
    if (cached) {
      return response.render("wrapped", { title, ...cached });
    }

    const availableYears = await this.wrappedService.availableYears(user.userId, now);
    if (!availableYears.includes(year)) {
      return response.redirect("/wrapped");
    }

    const summary = await this.wrappedService.buildWrapped(user.userId, year, now);
    if (!summary) {
      return response.redirect("/wrapped");
    }

    const model = buildWrappedViewModel(summary);
    await this.cacheService.set(cacheKey, model, isCurrentYear ? CURRENT_YEAR_TTL : PAST_YEAR_TTL, user.userId);
    return response.render("wrapped", { title, ...model });
  }
}
