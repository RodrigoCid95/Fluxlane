export class VisitsController {
  @Get('/')
  index(req: FXLHTTP.Request<{ visits?: number }>, res: FXLHTTP.Response) {
    req.session.visits = (req.session.visits ?? 0) + 1
    res.json({ visits: req.session.visits })
  }
}
