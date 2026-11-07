import { Router } from 'express';
import { authRouter } from './auth.js';
import { categoriesRouter } from './categories.js';
import { customersRouter } from './customers.js';
import { healthRouter } from './health.js';
import { importRouter } from './import.js';
import { posRouter, settingsRouter } from './pos.js';
import { productsRouter } from './products.js';
import { returnsRouter } from './returns.js';
import { salesRouter } from './sales.js';
import { stockRouter } from './stock.js';
import { usersRouter } from './users.js';

export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/users', usersRouter);
apiRouter.use('/categories', categoriesRouter);
apiRouter.use('/products', productsRouter);
apiRouter.use('/stock', stockRouter);
apiRouter.use('/import', importRouter);
apiRouter.use('/pos', posRouter);
apiRouter.use('/sales', salesRouter);
apiRouter.use('/customers', customersRouter);
apiRouter.use('/settings', settingsRouter);
apiRouter.use('/returns', returnsRouter);
