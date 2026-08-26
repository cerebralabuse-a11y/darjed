require('dotenv').config();

const http = require('http');
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');


// ============================================================
// CONFIGURATION
// ============================================================

const PORT = Number(process.env.PORT || 3000);

const FILE = path.join(
    __dirname,
    'index.html'
);


// ============================================================
// SUPABASE CONFIGURATION
// ============================================================

const SUPABASE_URL =
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL;

const SUPABASE_SECRET_KEY =
    process.env.SUPABASE_SECRET_KEY;


if (!SUPABASE_URL) {

    console.error('');
    console.error(
        '=============================================='
    );
    console.error(
        'ERROR: SUPABASE URL IS MISSING'
    );
    console.error(
        '=============================================='
    );
    console.error('');
    console.error(
        'Add this to your .env file:'
    );
    console.error('');
    console.error(
        'NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co'
    );
    console.error('');

    process.exit(1);
}


if (!SUPABASE_SECRET_KEY) {

    console.error('');
    console.error(
        '=============================================='
    );
    console.error(
        'ERROR: SUPABASE SECRET KEY IS MISSING'
    );
    console.error(
        '=============================================='
    );
    console.error('');
    console.error(
        'Add this to your .env file:'
    );
    console.error('');
    console.error(
        'SUPABASE_SECRET_KEY=sb_secret_xxxxx'
    );
    console.error('');

    process.exit(1);
}


// ============================================================
// SUPABASE CLIENT
// ============================================================
//
// IMPORTANT:
//
// SUPABASE_SECRET_KEY must NEVER be placed inside
// index.html or any browser-side JavaScript.
//
// It stays only on this Node.js server.
//

const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_SECRET_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);


console.log('');
console.log(
    '=============================================='
);

console.log(
    'SUPABASE CONFIGURATION'
);

console.log(
    '=============================================='
);

console.log(
    'Supabase URL:',
    SUPABASE_URL
);

console.log(
    'Server secret key loaded:',
    SUPABASE_SECRET_KEY
        ? 'YES'
        : 'NO'
);

console.log(
    '=============================================='
);

console.log('');


// ============================================================
// RESPONSE HELPERS
// ============================================================

function sendJson(
    res,
    statusCode,
    payload
) {

    res.writeHead(
        statusCode,
        {
            'Content-Type':
                'application/json; charset=utf-8',

            'Cache-Control':
                'no-store'
        }
    );

    res.end(
        JSON.stringify(payload)
    );
}


function sendText(
    res,
    statusCode,
    text,
    contentType =
        'text/plain; charset=utf-8'
) {

    res.writeHead(
        statusCode,
        {
            'Content-Type':
                contentType
        }
    );

    res.end(text);
}


// ============================================================
// PARSE REQUEST BODY
// ============================================================

function parseBody(req) {

    return new Promise(
        (resolve, reject) => {

            let body = '';


            req.on(
                'data',
                chunk => {

                    body += chunk;


                    if (
                        body.length >
                        1024 * 1024
                    ) {

                        reject(
                            new Error(
                                'Request body too large.'
                            )
                        );

                        req.destroy();
                    }
                }
            );


            req.on(
                'end',
                () => {

                    if (!body) {

                        resolve({});

                        return;
                    }


                    try {

                        const parsed =
                            JSON.parse(body);

                        resolve(parsed);

                    } catch (error) {

                        reject(
                            new Error(
                                'Invalid JSON body.'
                            )
                        );
                    }
                }
            );


            req.on(
                'error',
                reject
            );
        }
    );
}


// ============================================================
// VALIDATION
// ============================================================

function isUuid(value) {

    return (
        typeof value === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
            .test(value)
    );
}


function validTier(value) {

    return [
        'S',
        'A',
        'B',
        'C',
        'D',
        'F'
    ].includes(value);
}


function validIcon(value) {

    return [
        'smile',
        'aura',
        'brain',
        'heart',
        'code',
        'sparkle'
    ].includes(value);
}


// ============================================================
// ENSURE ANONYMOUS VOTER EXISTS
// ============================================================

async function ensureVoter(
    voterUuid
) {

    console.log('');
    console.log(
        'Checking anonymous voter:'
    );

    console.log(
        voterUuid
    );


    // --------------------------------------------------------
    // Check whether voter already exists
    // --------------------------------------------------------

    const {
        data: existingVoter,
        error: lookupError
    } = await supabase
        .from('voters')
        .select(
            'id, voter_uuid, created_at'
        )
        .eq(
            'voter_uuid',
            voterUuid
        )
        .maybeSingle();


    if (lookupError) {

        console.error('');
        console.error(
            'VOTER LOOKUP ERROR'
        );

        console.error(
            lookupError
        );

        throw lookupError;
    }


    // --------------------------------------------------------
    // Existing voter
    // --------------------------------------------------------

    if (existingVoter) {

        console.log(
            'Existing voter found:',
            existingVoter.id
        );

        return existingVoter;
    }


    // --------------------------------------------------------
    // Create voter
    // --------------------------------------------------------

    console.log(
        'Voter does not exist.'
    );

    console.log(
        'Creating new voter...'
    );


    const {
        data: newVoter,
        error: insertError
    } = await supabase
        .from('voters')
        .insert(
            {
                voter_uuid:
                    voterUuid
            }
        )
        .select(
            'id, voter_uuid, created_at'
        )
        .single();


    if (insertError) {

        // If another request created the voter
        // at exactly the same time, retrieve it.

        if (
            insertError.code ===
            '23505'
        ) {

            const {
                data: retryVoter,
                error: retryError
            } = await supabase
                .from('voters')
                .select(
                    'id, voter_uuid, created_at'
                )
                .eq(
                    'voter_uuid',
                    voterUuid
                )
                .single();


            if (retryError) {

                throw retryError;
            }


            return retryVoter;
        }


        console.error('');
        console.error(
            'VOTER INSERT ERROR'
        );

        console.error(
            insertError
        );

        throw insertError;
    }


    console.log(
        'New voter created:',
        newVoter.id
    );


    return newVoter;
}


// ============================================================
// CREATE HTTP SERVER
// ============================================================

const server = http.createServer(
    async (req, res) => {

        try {

            const url = new URL(
                req.url,
                `http://${
                    req.headers.host ||
                    'localhost'
                }`
            );


            const pathname =
                url.pathname;


            // ==================================================
            // HEALTH CHECK
            // ==================================================

            if (
                req.method === 'GET' &&
                pathname === '/api/health'
            ) {

                return sendJson(
                    res,
                    200,
                    {
                        ok: true,

                        message:
                            'DARJED server is running.'
                    }
                );
            }


            // ==================================================
            // GET ROOMS
            // ==================================================

            if (
                req.method === 'GET' &&
                pathname === '/api/rooms'
            ) {

                console.log(
                    'GET /api/rooms'
                );


                const {
                    data,
                    error
                } = await supabase
                    .from('rooms')
                    .select(
                        `
                        id,
                        name,
                        icon_type,
                        description,
                        created_at
                        `
                    )
                    .order(
                        'created_at',
                        {
                            ascending: true
                        }
                    );


                if (error) {

                    console.error(
                        'ROOMS ERROR:',
                        error
                    );


                    return sendJson(
                        res,
                        500,
                        {
                            error:
                                error.message,

                            code:
                                error.code,

                            details:
                                error.details,

                            hint:
                                error.hint
                        }
                    );
                }


                return sendJson(
                    res,
                    200,
                    data || []
                );
            }


            // ==================================================
            // CREATE ROOM
            // ==================================================

            if (
                req.method === 'POST' &&
                pathname === '/api/rooms'
            ) {

                const body =
                    await parseBody(req);


                const id =
                    String(
                        body.id || ''
                    ).trim();


                const name =
                    String(
                        body.name || ''
                    ).trim();


                const description =
                    String(
                        body.description || ''
                    ).trim();


                const iconType =
                    String(
                        body.iconType ||
                        'sparkle'
                    );


                if (
                    !id ||
                    !/^[a-zA-Z0-9_-]{2,80}$/
                        .test(id)
                ) {

                    return sendJson(
                        res,
                        400,
                        {
                            error:
                                'Invalid room ID.'
                        }
                    );
                }


                if (
                    !name ||
                    name.length > 100
                ) {

                    return sendJson(
                        res,
                        400,
                        {
                            error:
                                'Invalid room name.'
                        }
                    );
                }


                if (
                    !validIcon(
                        iconType
                    )
                ) {

                    return sendJson(
                        res,
                        400,
                        {
                            error:
                                'Invalid room icon.'
                        }
                    );
                }


                console.log('');
                console.log(
                    'Creating room:'
                );

                console.log(
                    {
                        id,
                        name,
                        iconType,
                        description
                    }
                );


                const {
                    data,
                    error
                } = await supabase
                    .from('rooms')
                    .insert(
                        {
                            id,

                            name,

                            icon_type:
                                iconType,

                            description:
                                description ||
                                'Custom student ranking room'
                        }
                    )
                    .select(
                        `
                        id,
                        name,
                        icon_type,
                        description,
                        created_at
                        `
                    )
                    .single();


                if (error) {

                    console.error(
                        'CREATE ROOM ERROR:',
                        error
                    );


                    return sendJson(
                        res,
                        400,
                        {
                            error:
                                error.message,

                            code:
                                error.code,

                            details:
                                error.details,

                            hint:
                                error.hint
                        }
                    );
                }


                return sendJson(
                    res,
                    201,
                    {
                        success: true,

                        room:
                            data
                    }
                );
            }


            // ==================================================
            // CREATE / GET ANONYMOUS VOTER
            // ==================================================

            if (
                req.method === 'POST' &&
                pathname === '/api/voter'
            ) {

                const body =
                    await parseBody(req);


                const voterUuid =
                    body.voterUuid;


                console.log('');
                console.log(
                    'POST /api/voter'
                );

                console.log(
                    'Voter UUID:',
                    voterUuid
                );


                if (
                    !isUuid(
                        voterUuid
                    )
                ) {

                    return sendJson(
                        res,
                        400,
                        {
                            error:
                                'Invalid voter UUID.'
                        }
                    );
                }


                try {

                    const voter =
                        await ensureVoter(
                            voterUuid
                        );


                    return sendJson(
                        res,
                        200,
                        {
                            success: true,

                            voter:
                                voter
                        }
                    );

                } catch (error) {

                    console.error(
                        'VOTER API ERROR:',
                        error
                    );


                    return sendJson(
                        res,
                        500,
                        {
                            success: false,

                            error:
                                error.message,

                            code:
                                error.code ||
                                null,

                            details:
                                error.details ||
                                null,

                            hint:
                                error.hint ||
                                null
                        }
                    );
                }
            }


            // ==================================================
            // GET ALL RATINGS
            // ==================================================

            if (
                req.method === 'GET' &&
                pathname === '/api/ratings'
            ) {

                console.log(
                    'GET /api/ratings'
                );


                const {
                    data,
                    error
                } = await supabase
                    .from('ratings')
                    .select(
                        `
                        id,
                        voter_uuid,
                        student_id,
                        room_id,
                        tier,
                        score,
                        created_at,
                        updated_at
                        `
                    )
                    .order(
                        'created_at',
                        {
                            ascending: true
                        }
                    );


                if (error) {

                    console.error(
                        'GET RATINGS ERROR:',
                        error
                    );


                    return sendJson(
                        res,
                        500,
                        {
                            error:
                                error.message,

                            code:
                                error.code,

                            details:
                                error.details,

                            hint:
                                error.hint
                        }
                    );
                }


                return sendJson(
                    res,
                    200,
                    data || []
                );
            }


            // ==================================================
            // SUBMIT / UPDATE RATING
            // ==================================================

            if (
                req.method === 'POST' &&
                pathname === '/api/rating'
            ) {

                console.log('');
                console.log(
                    '=============================================='
                );

                console.log(
                    'NEW RATING REQUEST'
                );

                console.log(
                    '=============================================='
                );


                const body =
                    await parseBody(req);


                console.log(
                    'Request body:',
                    body
                );


                const voterUuid =
                    body.voterUuid;


                const studentId =
                    String(
                        body.studentId ||
                        ''
                    ).trim();


                const roomId =
                    String(
                        body.roomId ||
                        ''
                    ).trim();


                const tier =
                    String(
                        body.tier ||
                        ''
                    )
                        .trim()
                        .toUpperCase();


                const score =
                    Number(
                        body.score
                    );


                console.log('');
                console.log(
                    'Parsed rating:'
                );

                console.log(
                    {
                        voterUuid,
                        studentId,
                        roomId,
                        tier,
                        score
                    }
                );


                // ------------------------------------------------
                // Validate UUID
                // ------------------------------------------------

                if (
                    !isUuid(
                        voterUuid
                    )
                ) {

                    return sendJson(
                        res,
                        400,
                        {
                            error:
                                'Invalid voter UUID.'
                        }
                    );
                }


                // ------------------------------------------------
                // Validate student
                // ------------------------------------------------

                if (
                    !/^s\d+$/.test(
                        studentId
                    )
                ) {

                    return sendJson(
                        res,
                        400,
                        {
                            error:
                                'Invalid student ID.'
                        }
                    );
                }


                // ------------------------------------------------
                // Validate room
                // ------------------------------------------------

                if (
                    !/^[a-zA-Z0-9_-]{2,80}$/
                        .test(roomId)
                ) {

                    return sendJson(
                        res,
                        400,
                        {
                            error:
                                'Invalid room ID.'
                        }
                    );
                }


                // ------------------------------------------------
                // Validate tier
                // ------------------------------------------------

                if (
                    !validTier(
                        tier
                    )
                ) {

                    return sendJson(
                        res,
                        400,
                        {
                            error:
                                'Invalid tier. Expected S, A, B, C, D or F.'
                        }
                    );
                }


                // ------------------------------------------------
                // Validate score
                // ------------------------------------------------

                if (
                    !Number.isFinite(
                        score
                    ) ||
                    score < 0 ||
                    score > 10
                ) {

                    return sendJson(
                        res,
                        400,
                        {
                            error:
                                'Score must be between 0 and 10.'
                        }
                    );
                }


                // ------------------------------------------------
                // Make sure voter exists
                // ------------------------------------------------

                try {

                    await ensureVoter(
                        voterUuid
                    );

                } catch (error) {

                    console.error('');
                    console.error(
                        'VOTER CREATION FAILED'
                    );

                    console.error(
                        error
                    );


                    return sendJson(
                        res,
                        500,
                        {
                            success: false,

                            error:
                                'Could not create/find anonymous voter.',

                            message:
                                error.message,

                            code:
                                error.code ||
                                null,

                            details:
                                error.details ||
                                null,

                            hint:
                                error.hint ||
                                null
                        }
                    );
                }


                // ------------------------------------------------
                // Prepare rating
                // ------------------------------------------------

                const ratingPayload = {

                    voter_uuid:
                        voterUuid,

                    student_id:
                        studentId,

                    room_id:
                        roomId,

                    tier:
                        tier,

                    score:
                        score
                };


                console.log('');
                console.log(
                    'Saving rating:'
                );

                console.log(
                    ratingPayload
                );


                // ------------------------------------------------
                // INSERT OR UPDATE RATING
                // ------------------------------------------------

                const {
                    data,
                    error
                } = await supabase
                    .from('ratings')
                    .upsert(
                        ratingPayload,
                        {
                            onConflict:
                                'voter_uuid,student_id,room_id'
                        }
                    )
                    .select(
                        `
                        id,
                        voter_uuid,
                        student_id,
                        room_id,
                        tier,
                        score,
                        created_at,
                        updated_at
                        `
                    )
                    .single();


                if (error) {

                    console.error('');
                    console.error(
                        '=============================================='
                    );

                    console.error(
                        'SUPABASE RATING ERROR'
                    );

                    console.error(
                        '=============================================='
                    );

                    console.error(
                        'Message:',
                        error.message
                    );

                    console.error(
                        'Code:',
                        error.code
                    );

                    console.error(
                        'Details:',
                        error.details
                    );

                    console.error(
                        'Hint:',
                        error.hint
                    );

                    console.error(
                        'Full error:',
                        error
                    );

                    console.error(
                        '=============================================='
                    );


                    return sendJson(
                        res,
                        500,
                        {
                            success: false,

                            error:
                                error.message,

                            code:
                                error.code ||
                                null,

                            details:
                                error.details ||
                                null,

                            hint:
                                error.hint ||
                                null
                        }
                    );
                }


                // ------------------------------------------------
                // SUCCESS
                // ------------------------------------------------

                console.log('');
                console.log(
                    '=============================================='
                );

                console.log(
                    'RATING SAVED SUCCESSFULLY'
                );

                console.log(
                    '=============================================='
                );

                console.log(
                    data
                );

                console.log(
                    '=============================================='
                );

                console.log('');


                return sendJson(
                    res,
                    200,
                    {
                        success: true,

                        message:
                            'Rating saved successfully.',

                        rating:
                            data
                    }
                );
            }


            // ==================================================
            // SERVE INDEX.HTML
            // ==================================================

            if (
                req.method === 'GET' &&
                (
                    pathname === '/' ||
                    pathname === '/index.html'
                )
            ) {

                fs.readFile(
                    FILE,
                    (
                        err,
                        data
                    ) => {

                        if (err) {

                            console.error(
                                'INDEX.HTML ERROR:',
                                err
                            );


                            return sendText(
                                res,
                                500,
                                'Error loading index.html'
                            );
                        }


                        res.writeHead(
                            200,
                            {
                                'Content-Type':
                                    'text/html; charset=utf-8'
                            }
                        );


                        res.end(
                            data
                        );
                    }
                );


                return;
            }


            // ==================================================
            // SERVE LOGO
            // ==================================================

            if (
                req.method === 'GET' &&
                pathname === '/logo.jpg'
            ) {

                const logoPath =
                    path.join(
                        __dirname,
                        'logo.jpg'
                    );


                fs.readFile(
                    logoPath,
                    (
                        err,
                        data
                    ) => {

                        if (err) {

                            return sendText(
                                res,
                                404,
                                'Logo not found'
                            );
                        }


                        res.writeHead(
                            200,
                            {
                                'Content-Type':
                                    'image/jpeg',

                                'Cache-Control':
                                    'public, max-age=86400'
                            }
                        );


                        res.end(
                            data
                        );
                    }
                );


                return;
            }


            // ==================================================
            // SERVE LOCAL PROFILE IMAGES
            // ==================================================
            //
            // Your folder:
            //
            // darjed-main/
            // └── images/
            //     ├── kundan netke.png
            //     ├── aarti pawar.png
            //     ├── ...
            //
            // Browser URL:
            //
            // /images/kundan%20netke.png
            //
            // ==================================================

            if (
                req.method === 'GET' &&
                pathname.startsWith(
                    '/images/'
                )
            ) {

                try {

                    const requestedName =
                        decodeURIComponent(
                            pathname.slice(
                                '/images/'.length
                            )
                        );


                    // Security:
                    // prevent ../ and nested paths.

                    if (
                        !requestedName ||
                        requestedName.includes(
                            '..'
                        ) ||
                        requestedName.includes(
                            '/'
                        ) ||
                        requestedName.includes(
                            '\\'
                        )
                    ) {

                        return sendText(
                            res,
                            400,
                            'Invalid image path'
                        );
                    }


                    // Supported formats

                    const contentTypes = {

                        '.png':
                            'image/png',

                        '.jpg':
                            'image/jpeg',

                        '.jpeg':
                            'image/jpeg',

                        '.webp':
                            'image/webp',

                        '.gif':
                            'image/gif'
                    };


                    const extension =
                        path.extname(
                            requestedName
                        ).toLowerCase();


                    const contentType =
                        contentTypes[
                            extension
                        ];


                    if (!contentType) {

                        return sendText(
                            res,
                            415,
                            'Unsupported image type'
                        );
                    }


                    // Actual file location

                    const imagePath =
                        path.join(
                            __dirname,
                            'images',
                            requestedName
                        );


                    console.log(
                        'Loading image:',
                        requestedName
                    );


                    fs.readFile(
                        imagePath,
                        (
                            err,
                            data
                        ) => {

                            if (err) {

                                if (
                                    err.code ===
                                    'ENOENT'
                                ) {

                                    console.error(
                                        'IMAGE NOT FOUND:',
                                        requestedName
                                    );


                                    return sendText(
                                        res,
                                        404,
                                        `Image not found: ${requestedName}`
                                    );
                                }


                                console.error(
                                    'IMAGE READ ERROR:',
                                    err
                                );


                                return sendText(
                                    res,
                                    500,
                                    'Error loading image'
                                );
                            }


                            res.writeHead(
                                200,
                                {
                                    'Content-Type':
                                        contentType,

                                    'Cache-Control':
                                        'public, max-age=86400'
                                }
                            );


                            res.end(
                                data
                            );
                        }
                    );


                    return;

                } catch (error) {

                    console.error(
                        'IMAGE ROUTE ERROR:',
                        error
                    );


                    return sendText(
                        res,
                        500,
                        'Error loading image'
                    );
                }
            }


            // ==================================================
            // 404
            // ==================================================

            return sendText(
                res,
                404,
                'Not found'
            );


        } catch (error) {

            console.error('');
            console.error(
                '=============================================='
            );

            console.error(
                'UNHANDLED SERVER ERROR'
            );

            console.error(
                '=============================================='
            );

            console.error(
                error
            );

            console.error(
                '=============================================='
            );


            return sendJson(
                res,
                500,
                {
                    success: false,

                    error:
                        error.message ||
                        'Internal server error.'
                }
            );
        }
    }
);


// ============================================================
// START SERVER
// ============================================================

server.listen(
    PORT,
    () => {

        console.log('');
        console.log(
            '=============================================='
        );

        console.log(
            `DARJED server running at http://localhost:${PORT}/`
        );

        console.log(
            '=============================================='
        );

        console.log('');
    }
);