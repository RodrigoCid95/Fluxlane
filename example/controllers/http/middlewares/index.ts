export const verifySession: FXLHTTP.Middleware = (req: FXLHTTP.Request<Chat.SessionData>, res: FXLHTTP.Response, next: Next): void => {
  if (req.session.user) {
    next()
  } else {
    res.redirect('/login')
  }
}

export const verifyNotSession: FXLHTTP.Middleware = (req: FXLHTTP.Request<Chat.SessionData>, res: FXLHTTP.Response, next: Next): void => {
  if (!req.session.user) {
    next()
  } else {
    res.redirect('/')
  }
}
