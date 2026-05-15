import type {Request, Response, NextFunction} from 'express'

export default function logger(req: Request, res: Response, next: NextFunction): void {
    console.log('Original request hit : '+ req.url);
    next();
}
