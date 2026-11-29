import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common'

/** Роль, срок и открытые страницы гостя уходят в заголовках X-Role, X-Guest-Expires и X-Guest-Pages: сайту нужно знать, что гостю ничего не сохраняется. */
@Injectable()
export class RoleHeadersInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler) {
    const http = ctx.switchToHttp()
    const who = http.getRequest().who
    if (who) {
      const res = http.getResponse()
      res.setHeader('X-Role', who.role)
      if (who.role === 'guest') {
        res.setHeader('X-Guest-Expires', String(who.expires))
        // открытые страницы (id через запятую); заголовка нет: открыто всё
        if (who.pages.length) res.setHeader('X-Guest-Pages', who.pages.join(','))
      }
    }
    return next.handle()
  }
}
