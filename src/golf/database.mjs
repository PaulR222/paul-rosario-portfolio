import pg from 'pg';

export function postgres(url){
  const pool=new pg.Pool({connectionString:url,max:3,idleTimeoutMillis:10000,connectionTimeoutMillis:6000});
  return {
    query:(...args)=>pool.query(...args),
    async transaction(fn){
      const client=await pool.connect();
      try{
        await client.query('begin');
        const result=await fn(client);
        await client.query('commit');
        return result;
      }catch(error){
        await client.query('rollback');
        throw error;
      }finally{client.release();}
    },
  };
}
