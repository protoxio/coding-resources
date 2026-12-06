import {
    AnimationAction,
    AnimationClip,
    AnimationMixer,
    ColorManagement,
    FileLoader,
    LoopOnce,
    Mesh,
    PerspectiveCamera,
    Scene,
    ShaderMaterial,
    SkinnedMesh,
    SRGBColorSpace,
    Texture,
    TextureLoader,
    Vector2,
    WebGLRenderer
} from "three";
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import GuiManager from "./GuiManager";
import {getRandomInt} from "./MathUtil";

export default class ShaderTester {

    shaderName: string;

    canvas: HTMLCanvasElement;
    renderer: WebGLRenderer;
    camera: PerspectiveCamera;
    scene: Scene;

    guiManager: GuiManager;

    fileLoader: FileLoader;
    glbLoader: GLTFLoader;
    textureLoader: TextureLoader;

    mesh: Mesh | SkinnedMesh | undefined; // the weapon models are a SkinnedMesh, because they are rigged for animations
    material: ShaderMaterial | undefined;

    texture: Texture | undefined;

    lastTime: number;
    deltaTime: number;
    timeSinceLastKill: number;
    timeSinceLastShot: number;
    print: number;

    animationMixer: AnimationMixer | undefined;
    shootAnimation: AnimationAction | undefined;

    constructor(shaderName: string) {

        this.shaderName = shaderName;

        this.canvas = document.getElementById("threeCanvas") as HTMLCanvasElement;

        this.renderer = new WebGLRenderer({
            canvas: this.canvas,
            antialias: false,
            powerPreference: "high-performance",
            precision: "highp",
            alpha: true,
        });

        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.outputColorSpace = SRGBColorSpace;
        this.renderer.setPixelRatio(window.devicePixelRatio);

        ColorManagement.enabled = false;

        this.camera = new PerspectiveCamera(20, window.innerWidth / window.innerHeight, 0.01, 100);
        this.camera.position.z = -10;

        this.scene = new Scene();
        this.scene.add(this.camera);

        new OrbitControls(this.camera, this.canvas);


        const resize = () => {
            this.canvas.style.width = window.innerWidth + "px";
            this.canvas.style.height = window.innerHeight + "px";

            this.renderer.setSize(window.innerWidth, window.innerHeight, false);

            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
        };

        window.onresize = resize;
        resize();

        this.fileLoader = new FileLoader();
        this.glbLoader = new GLTFLoader();
        this.textureLoader = new TextureLoader();

        // this.mesh = new Mesh(new PlaneGeometry(4.5, 4.5));
        // this.mesh = new Mesh(new DodecahedronGeometry(1, 1));
        // this.mesh = new Mesh(new BoxGeometry(2, 2, 2));

        this.guiManager = new GuiManager(async (weapon: string) => {
                this.loadModel(weapon).catch(console.error);
            }, async (url: string) => {
                this.texture = await this.textureLoader.loadAsync(url);
                this.texture.flipY = false;
                this.texture.generateMipmaps = false;
                this.material.uniforms["uChannel0"].value = this.texture;
            }, (print: number) => {
                this.print = print;
                this.material.uniforms["uPrint"].value = this.print;
            }, () => {
                this.timeSinceLastKill = 0;
            },() => {
                this.timeSinceLastShot = 0;
            }, () => {
                this.shootAnimation?.reset().play();
            }, async (shader: string) => {
                this.shaderName = shader;
                this.texture = undefined;
                if (this.mesh) {
                    await this.createMaterial();
                }
            },
            this.shaderName,
        );


        this.lastTime = performance.now();
        this.deltaTime = 0;
        this.timeSinceLastKill = 0;
        this.timeSinceLastShot = 0;
        this.print = 1;

        this.animate();
    }

    animate = () => {

        window.requestAnimationFrame(this.animate);

        const now = performance.now();
        this.deltaTime = (now - this.lastTime) * 0.001; // deltaTime in seconds
        this.lastTime = now;

        this.animationMixer?.update(this.deltaTime);

        this.renderer.render(this.scene, this.camera);

    }

    async createMaterial() {

        const vertexShader = await this.fileLoader.loadAsync(`./shaders/${this.shaderName}/vertex.vert`) as string;
        const fragmentShader = await this.fileLoader.loadAsync(`./shaders/${this.shaderName}/fragment.frag`) as string;

        if (!this.texture) {
            const textureResult = await this.textureLoader.loadAsync(`./shaders/${this.shaderName}/uTexture0.png`).catch(() => console.log("found no default texture for shader:", this.shaderName));
            if (textureResult) {
                textureResult.flipY = false;
                textureResult.generateMipmaps = false;
                this.texture = textureResult;
            }
        }

        const uniforms = {
            uTime: {value: 1}, // start with 1 to avoid potential divisions by 0
            uResolution: {value: new Vector2(window.innerWidth, window.innerHeight)},
            uChannel0: {value: this.texture ? this.texture : await this.textureLoader.loadAsync("./images/missing.png")},
            uPrint: {value: getRandomInt(0, 999)}, // same number range as ingame just random
            uTimeSinceLastKill: {value: 99999},
            uTimeSinceLastShot: {value: 99999},
        };

        const shaderMaterial = new ShaderMaterial({
            uniforms: uniforms,
            vertexShader: vertexShader,
            fragmentShader: fragmentShader
        });

        this.mesh.onBeforeRender = () => {
            // do not adjust this multiplier and scale the time in the shader instead
            uniforms.uTime.value += 1.2 * this.deltaTime;
            this.timeSinceLastKill += this.deltaTime;
            this.timeSinceLastShot += this.deltaTime;
            uniforms.uTimeSinceLastKill.value = this.timeSinceLastKill;
            uniforms.uTimeSinceLastShot.value = this.timeSinceLastShot;
        }

        this.mesh.material = shaderMaterial;
        this.material = shaderMaterial;
    }

    async loadModel(name: string) {

        this.glbLoader.load(`/models/${name}.glb`, async (glb) => {

            const model = glb.scene.children[0];
            const skinnedMesh = (model.children[0] ? model.children[0] : model) as SkinnedMesh;

            this.animationMixer = new AnimationMixer(skinnedMesh);

            const shootClip = AnimationClip.findByName(glb.animations, "shoot");
            if (shootClip) {
                this.shootAnimation = this.animationMixer.clipAction(shootClip).setLoop(LoopOnce, 1);
            }

            // cleanup of previous model
            if (this.mesh) {

                // to not modify the scene graph in traverse
                const objectsToRemove = new Set<Mesh>();

                this.scene.traverse((obj: Mesh) => {
                    objectsToRemove.add(obj)
                    if (obj.material) {
                        if (Array.isArray(obj.material)) {
                            obj.material.forEach(m => m.dispose());
                        } else {
                            obj.material.dispose();
                        }
                    }
                    if (obj.geometry) obj.geometry.dispose();
                });

                objectsToRemove.forEach((obj) => {
                    this.scene.remove(obj);
                });
            }

            this.mesh = skinnedMesh;
            await this.createMaterial();

            this.mesh.rotateY(-Math.PI * 0.5);
            this.mesh.scale.setScalar(0.4);

            this.scene.add(model);
        });

    }

}
